import { Transform } from 'node:stream';

export const HEAD_BOUND = 64 * 1024;

const DOCTYPE = '<!doctype';
const UTF8_BOM = Buffer.from([0xef, 0xbb, 0xbf]);
const UTF16_BOMS = [Buffer.from([0xff, 0xfe]), Buffer.from([0xfe, 0xff])];
const SPACES: ReadonlySet<number> = new Set([9, 10, 12, 13, 32]);
const LESS_THAN = 0x3c;
const GREATER_THAN = 0x3e;
const BANG = 0x21;
const QUESTION = 0x3f;
const DASH = 0x2d;

function startsWith(head: Buffer, at: number, text: string): boolean {
  return head.toString('latin1', at, at + text.length).toLowerCase() === text;
}

function findCommentEnd(head: Buffer, from: number): number {
  for (let at = from; at < head.length - 2; at += 1) {
    if (head[at] !== DASH || head[at + 1] !== DASH) {
      continue;
    }
    if (head[at + 2] === GREATER_THAN) {
      return at + 3;
    }
    if (head[at + 2] === BANG && head[at + 3] === GREATER_THAN) {
      return at + 4;
    }
  }
  return -1;
}

function findTagEnd(head: Buffer, from: number): number {
  const end = head.indexOf(GREATER_THAN, from);
  return end === -1 ? -1 : end + 1;
}

export function findInsertionPoint(head: Buffer): number | null {
  if (UTF16_BOMS.some((bom) => head.subarray(0, bom.length).equals(bom))) {
    return null;
  }
  const start = head.subarray(0, UTF8_BOM.length).equals(UTF8_BOM)
    ? UTF8_BOM.length
    : 0;
  let at = start;
  for (;;) {
    while (SPACES.has(head[at])) {
      at += 1;
    }
    const isCut =
      head.length >= HEAD_BOUND && head.length - at < DOCTYPE.length;
    if (at >= head.length || isCut) {
      return start;
    }
    const next = head[at + 1];
    if (head[at] !== LESS_THAN || (next !== BANG && next !== QUESTION)) {
      return at;
    }
    if (startsWith(head, at, DOCTYPE)) {
      const end = findTagEnd(head, at);
      return end === -1 ? start : end;
    }
    const end = startsWith(head, at, '<!--')
      ? findCommentEnd(head, at + 2)
      : findTagEnd(head, at);
    if (end === -1) {
      return start;
    }
    at = end;
  }
}

export function insertIntoPage(tag: string): Transform {
  let head: Buffer[] | null = [];
  let size = 0;

  function release(output: Transform): void {
    const start = Buffer.concat(head!);
    head = null;
    const at = findInsertionPoint(start.subarray(0, HEAD_BOUND));
    if (at === null) {
      output.push(start);
      return;
    }
    output.push(start.subarray(0, at));
    output.push(tag);
    output.push(start.subarray(at));
  }

  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      if (head === null) {
        callback(null, chunk);
        return;
      }
      head.push(chunk);
      size += chunk.length;
      if (size >= HEAD_BOUND) {
        release(this);
      }
      callback();
    },
    flush(callback) {
      if (head !== null) {
        release(this);
      }
      callback();
    },
  });
}

function escapeAttribute(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function writeStorageTag(
  script: string,
  address: string | null,
): string {
  const attribute =
    address === null ? '' : ` data-pl-page="${escapeAttribute(address)}"`;
  return `<script${attribute}>${script}</script>`;
}
