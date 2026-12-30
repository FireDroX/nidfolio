import { Logger } from '@nestjs/common';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDeflate } from 'node:zlib';
import type { MockInstance } from 'vitest';
import { column, pdf } from '../../../test/support/pdf.js';
import { CvServiceBusyException } from '../../common/exceptions/cv-imports/cv-service-busy.exception.js';
import { CvTooLargeException } from '../../common/exceptions/cv-imports/cv-too-large.exception.js';
import { UnreadableCvException } from '../../common/exceptions/cv-imports/unreadable-cv.exception.js';
import type { TurnQueue } from '../../common/turn-queue.js';
import {
  CV_TIMEOUT_MS,
  MAX_CV_BYTES,
  MAX_WAITING_CVS,
  MAX_WORKER_HEAP_MB,
} from '../cv-imports.constants.js';
import { PdfTextReaderService } from './pdf-text-reader.service.js';

const LINE =
  'Une ligne de texte ordinaire et assez longue pour ce CV entièrement fictif';
const DOCUMENT = pdf([{ lines: column(40, [LINE]) }]);

async function inflationBomb(megabytes: number): Promise<Buffer> {
  const deflate = createDeflate();
  const parts: Buffer[] = [];
  deflate.on('data', (part: Buffer) => parts.push(part));
  const spaces = Buffer.alloc(1024 * 1024, ' ');
  for (let index = 0; index < megabytes; index += 1) {
    if (!deflate.write(spaces)) {
      await once(deflate, 'drain');
    }
  }
  deflate.end();
  await once(deflate, 'end');
  return pdf([{ deflated: Buffer.concat(parts) }]);
}

describe('PdfTextReaderService', () => {
  let folder: string;
  let warn: MockInstance<Logger['warn']>;

  const save = async (content: Buffer, name = 'cv.pdf') => {
    const path = join(folder, name);
    await writeFile(path, content);
    return path;
  };

  const limited = (limits: { timeoutMs?: number; maxBufferBytes?: number }) =>
    new PdfTextReaderService({
      timeoutMs: CV_TIMEOUT_MS,
      maxHeapMb: MAX_WORKER_HEAP_MB,
      maxBufferBytes: 1024 * 1024 * 1024,
      ...limits,
    });

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'pdf-reader-spec-'));
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(folder, { recursive: true, force: true });
  });

  it('gives the text and the contact details, found in its thread', async () => {
    const path = await save(
      pdf([
        {
          lines: column(40, [LINE, 'camille@exemple.fr']),
          links: ['https://example.org/'],
        },
        { links: ['ftp://example.org/', 'tel:0612345678'] },
      ]),
    );
    await expect(new PdfTextReaderService().read(path)).resolves.toEqual({
      text: LINE,
      email: 'camille@exemple.fr',
      phone: '0612345678',
      links: ['https://example.org/'],
    });
    expect(warn).not.toHaveBeenCalled();
  });

  it('refuses a file over the limit before reading it', async () => {
    const path = await save(Buffer.alloc(MAX_CV_BYTES + 1));
    await expect(new PdfTextReaderService().read(path)).rejects.toThrow(
      CvTooLargeException,
    );
  });

  it('stops an inflation bomb on its memory', async () => {
    const path = await save(await inflationBomb(256));
    const reader = limited({
      timeoutMs: 60_000,
      maxBufferBytes: 32 * 1024 * 1024,
    });
    await expect(reader.read(path)).rejects.toThrow(UnreadableCvException);
    expect(warn.mock.calls).toEqual([
      ['The reading of a PDF was stopped: it took too much memory'],
    ]);
  }, 90_000);

  it('stops a reading that takes too long', async () => {
    const path = await save(DOCUMENT);
    await expect(limited({ timeoutMs: 1 }).read(path)).rejects.toThrow(
      UnreadableCvException,
    );
    expect(warn.mock.calls).toEqual([
      ['The reading of a PDF was stopped: it took too much time'],
    ]);
  });

  it('refuses a reading once enough are waiting, then accepts again', async () => {
    const path = await save(DOCUMENT);
    const reader = new PdfTextReaderService();
    const results = await Promise.allSettled(
      Array.from({ length: MAX_WAITING_CVS + 2 }, () => reader.read(path)),
    );
    const refused = results.filter((result) => result.status === 'rejected');
    expect(refused).toHaveLength(1);
    expect(refused[0].reason).toBeInstanceOf(CvServiceBusyException);
    await expect(reader.read(path)).resolves.toHaveProperty('text');
  }, 30_000);

  it('reports a failure of the reader itself as an error, not a bad file', async () => {
    const path = await save(DOCUMENT);
    const reader = new PdfTextReaderService();
    const turns = (reader as unknown as { turns: TurnQueue }).turns;
    vi.spyOn(turns, 'run').mockImplementation(async (work) => {
      await rm(path);
      return work();
    });
    await expect(reader.read(path)).rejects.toThrow(
      new Error('The PDF reader failed: ENOENT'),
    );
    expect(warn).not.toHaveBeenCalled();
  });
});
