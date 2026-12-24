import { Readable, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  findInsertionPoint,
  HEAD_BOUND,
  insertIntoPage,
  writeStorageTag,
} from './project-page.js';

const TAG = '<script>shim</script>';
const BOM = '\uFEFF';

async function insert(...chunks: Buffer[]): Promise<Buffer> {
  const received: Buffer[] = [];
  await pipeline(
    Readable.from(chunks, { objectMode: false }),
    insertIntoPage(TAG),
    new Writable({
      write(chunk: Buffer, _encoding, callback) {
        received.push(chunk);
        callback();
      },
    }),
  );
  return Buffer.concat(received);
}

async function insertText(text: string): Promise<string> {
  return (await insert(Buffer.from(text))).toString();
}

describe('insertIntoPage', () => {
  it.each([
    ['', '<!doctype html>', '<html lang="fr"><head></head></html>'],
    ['', '<!DOCTYPE html>', '\n<p>ok</p>'],
    [BOM, '<!doctype html>', '<p>ok</p>'],
    ['', ' \n\t\r\f<!-- a > b --><!---->\n<!doctype html>', '<html></html>'],
    ['', '<!--><!---><!-- x --!><!DocType html>', '<p>ok</p>'],
    ['', '<?xml version="1.0"?><!x><!doctype html>', '<p>ok</p>'],
    [
      '',
      '<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.01//EN" "http://www.w3.org/TR/html4/strict.dtd">',
      '<html></html>',
    ],
    ['', '', '<html lang="fr"><script>a()</script></html>'],
    [BOM, '', '<p>ok</p>'],
    ['', '<!-- generated -->\n', '<html></html>'],
    ['', '  \n', 'plain text'],
    ['', '', '<<!doctype html>'],
  ])('places the script right after %j%j', async (bom, lead, rest) => {
    expect(await insertText(bom + lead + rest)).toBe(bom + lead + TAG + rest);
  });

  it.each([
    ['', ''],
    ['', '<!-- never closed <script>a()</script>'],
    ['', '<!doctype html'],
    ['', '<!-- only a comment -->'],
    [BOM, ' <!-- only a comment --> '],
  ])('comes first after the BOM of %j%j', async (bom, rest) => {
    expect(await insertText(bom + rest)).toBe(bom + TAG + rest);
  });

  it('serves a UTF-16 page untouched', async () => {
    for (const bom of [
      [0xff, 0xfe],
      [0xfe, 0xff],
    ]) {
      const page = Buffer.from([...bom, 60, 0, 112, 0]);
      expect(await insert(page)).toEqual(page);
    }
  });

  it('keeps every byte whatever the chunks', async () => {
    const page = Buffer.from(
      `${BOM}<!-- é --><!doctype html><p>${'é'.repeat(HEAD_BOUND)}</p>`,
    );
    const expected = page
      .toString()
      .replace('<!doctype html>', `<!doctype html>${TAG}`);
    for (const size of [1, 7, 4096, HEAD_BOUND + 1]) {
      const chunks: Buffer[] = [];
      for (let at = 0; at < (size === 1 ? 64 : page.length); at += size) {
        chunks.push(page.subarray(at, at + size));
      }
      if (size === 1) {
        chunks.push(page.subarray(64));
      }
      expect((await insert(...chunks)).toString()).toBe(expected);
    }
  });

  it('never splits a doctype lying across the end of the head', async () => {
    for (const shift of [1, 5, 9, 12, 20]) {
      const lead = `<!--${'a'.repeat(HEAD_BOUND - 7 - shift)}-->`;
      const page = `${lead}<!doctype html><p>ok</p>`;
      const result = await insertText(page);
      expect([
        TAG + page,
        page.replace('<!doctype html>', `<!doctype html>${TAG}`),
      ]).toContain(result);
    }
  });

  it('falls back to the start when the head holds only comments', async () => {
    const page = `${'<!---->'.repeat(HEAD_BOUND)}<!doctype html>`;
    expect(await insertText(page)).toBe(TAG + page);
  });

  it.each(['<!---->', '<!-- -->', '<!-- -! - -- >', '<?', '<!x>', ' '])(
    'reads a hostile head of repeated %j in linear time',
    (part) => {
      const head = Buffer.from(
        part.repeat(Math.ceil(HEAD_BOUND / part.length)),
      ).subarray(0, HEAD_BOUND);
      const started = performance.now();
      for (let run = 0; run < 20; run += 1) {
        findInsertionPoint(head);
      }
      expect(performance.now() - started).toBeLessThan(2000);
    },
  );
});

describe('writeStorageTag', () => {
  it('carries the page address, escaped', () => {
    expect(writeStorageTag('code()', 'https://a.test/?q="<&>')).toBe(
      '<script data-pl-page="https://a.test/?q=&quot;&lt;&amp;&gt;">code()</script>',
    );
  });

  it('carries no address for a preview', () => {
    expect(writeStorageTag('code()', null)).toBe('<script>code()</script>');
  });
});
