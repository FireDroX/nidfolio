import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import {
  fakeUpload,
  fileForm,
  multipart,
  partHeader,
  type Part,
} from '../../../test/support/multipart.js';
import { BundleTooLargeException } from '../exceptions/projects/bundle-too-large.exception.js';
import {
  FORM_OVERHEAD_BYTES,
  STALL_TIMEOUT_MS,
  TEXT_PART_BYTES,
  withReceivedFile,
} from './file-receiver.js';

const MAX = 1000;
const FILE: Part = { name: 'file', filename: '../../evil.exe', content: 'zip' };
const PROJECT: Part = { name: 'project', content: '{"name":"Orbite"}' };

const rules = (withProject: boolean) => ({
  maxBytes: MAX,
  textPart: withProject ? 'project' : null,
  tooLarge: () => new BundleTooLargeException(),
});

describe('withReceivedFile', () => {
  const previous = process.env.TMPDIR;
  let sandbox: string;

  function receive(body: Buffer | Readable, withProject = false) {
    return withReceivedFile(
      fakeUpload(body),
      rules(withProject),
      async ({ path, text }) => ({
        file: await readFile(path, 'utf8'),
        project: text,
      }),
    );
  }

  function refusal(body: Buffer, withProject = false) {
    return receive(body, withProject).then(
      () => expect.fail('the upload was accepted'),
      (error: BundleTooLargeException) => ({
        status: error.getStatus(),
        ...(error.getResponse() as object),
      }),
    );
  }

  beforeEach(async () => {
    sandbox = await mkdtemp(join(tmpdir(), 'receiver-spec-'));
    process.env.TMPDIR = sandbox;
  });

  afterEach(async () => {
    expect(await readdir(sandbox)).toEqual([]);
    if (previous === undefined) {
      delete process.env.TMPDIR;
    } else {
      process.env.TMPDIR = previous;
    }
    await rm(sandbox, { recursive: true, force: true });
  });

  it('hands over the file and the project, then removes them', async () => {
    await expect(receive(multipart(PROJECT, FILE), true)).resolves.toEqual({
      file: 'zip',
      project: PROJECT.content,
    });
    await expect(receive(multipart(FILE))).resolves.toEqual({
      file: 'zip',
      project: null,
    });
  });

  it('accepts a file of exactly the limit and refuses one byte more', async () => {
    const exact = 'a'.repeat(MAX);
    await expect(receive(fileForm(exact))).resolves.toMatchObject({
      file: exact,
    });
    await expect(refusal(fileForm(`${exact}a`))).resolves.toMatchObject({
      status: 413,
      field: 'file',
    });
  });

  it('accepts a project of exactly its limit and refuses one byte more', async () => {
    const content = 'p'.repeat(TEXT_PART_BYTES);
    const form = (project: string) =>
      multipart({ name: 'project', content: project }, FILE);
    await expect(receive(form(content), true)).resolves.toMatchObject({
      project: content,
    });
    await expect(refusal(form(`${content}p`), true)).resolves.toMatchObject({
      status: 400,
      field: 'project',
    });
  });

  it('refuses an announced size over the cap without reading', async () => {
    const body = new Readable({
      read: () => expect.fail('the body was read'),
    });
    const length = String(MAX + FORM_OVERHEAD_BYTES + 1);
    await expect(
      withReceivedFile(
        fakeUpload(body, { 'content-length': length }),
        rules(false),
        () => Promise.resolve(),
      ),
    ).rejects.toThrow(BundleTooLargeException);
  });

  it('stops an endless preamble', async () => {
    let sent = 0;
    let parsed: number | undefined;
    const chunk = Buffer.alloc(16 * 1024, 'x');
    const body = new Readable({
      read() {
        setImmediate(() => {
          sent += chunk.length;
          this.push(chunk);
        });
      },
    });
    const unpipe = body.unpipe.bind(body);
    vi.spyOn(body, 'unpipe').mockImplementation((parser) => {
      parsed = sent;
      return unpipe(parser);
    });
    await expect(receive(body)).rejects.toThrow(BundleTooLargeException);
    expect(parsed).toBeLessThan(2 * FORM_OVERHEAD_BYTES);
    body.destroy();
  });

  it.each([
    ['no file', multipart(), false, 'file'],
    ['no project', multipart(FILE), true, 'project'],
    ['an unknown file', multipart({ ...FILE, name: 'other' }), false, 'other'],
    ['an unknown field', multipart(FILE, { ...PROJECT, name: 'x' }), true, 'x'],
    ['a project where none goes', multipart(PROJECT, FILE), false, 'project'],
    [
      'the file as a field',
      multipart({ ...PROJECT, name: 'file' }),
      false,
      'file',
    ],
    ['two files', multipart(FILE, FILE), false, 'file'],
    ['two projects', multipart(PROJECT, PROJECT, FILE), true, 'project'],
    [
      'too many parts',
      multipart(PROJECT, FILE, PROJECT, PROJECT),
      true,
      'project',
    ],
    ['a truncated form', fileForm('zip').subarray(0, -30), false, 'file'],
    ['only a part header', partHeader(FILE), false, 'file'],
    ['something else', Buffer.from('not a form'), false, 'file'],
  ])('answers 400 to %s', async (_, body, withProject, field) => {
    await expect(refusal(body, withProject)).resolves.toMatchObject({
      status: 400,
      field,
    });
  });

  it.each([
    ['another content type', 'application/zip', () => false],
    ['no boundary', 'multipart/form-data', () => 'multipart/form-data'],
  ])('answers 400 to %s', async (_, type, is) => {
    const request = fakeUpload(Buffer.from('x'), { 'content-type': type });
    Object.assign(request, { is });
    await expect(
      withReceivedFile(request, rules(false), () => Promise.resolve()),
    ).rejects.toMatchObject({ response: { field: 'file' } });
  });

  it('gives up when the client leaves', async () => {
    const body = new Readable({ read: () => undefined });
    body.push(partHeader(FILE));
    const received = receive(body);
    setImmediate(() => body.destroy());
    await expect(received).rejects.toMatchObject({
      response: { message: 'Incomplete upload', field: 'file' },
    });
  });

  it('gives up when nothing arrives any more', async () => {
    const body = new Readable({ read: () => undefined });
    body.push(partHeader(FILE));
    const upload = fakeUpload(body);
    const received = withReceivedFile(upload, rules(false), () =>
      expect.fail('the upload was accepted'),
    );
    await vi.waitFor(() => expect(upload.timeoutAfter).toBe(STALL_TIMEOUT_MS));
    upload.emit('timeout');
    await expect(received).rejects.toThrow('Incomplete upload');
    expect(upload.destroyed).toBe(true);
  });

  it('sets no time limit once the file is received', async () => {
    const upload = fakeUpload(multipart(FILE));
    await withReceivedFile(upload, rules(false), () => {
      expect(upload.timeoutAfter).toBe(0);
      return Promise.resolve();
    });
  });

  it('removes the file when its use fails', async () => {
    await expect(
      withReceivedFile(fakeUpload(multipart(FILE)), rules(false), () =>
        Promise.reject(new Error('later')),
      ),
    ).rejects.toThrow('later');
  });
});
