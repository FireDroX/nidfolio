import type { Request } from 'express';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';

const BOUNDARY = 'test-boundary';
export const MULTIPART_TYPE = `multipart/form-data; boundary=${BOUNDARY}`;

export interface Part {
  name: string;
  content: string | Buffer;
  filename?: string;
}

export function partHeader({ name, filename }: Omit<Part, 'content'>): Buffer {
  const file = filename === undefined ? '' : `; filename="${filename}"`;
  return Buffer.from(
    `--${BOUNDARY}\r\nContent-Disposition: form-data; name="${name}"${file}\r\n\r\n`,
  );
}

export function multipart(...parts: Part[]): Buffer {
  return Buffer.concat([
    ...parts.flatMap((part) => [
      partHeader(part),
      Buffer.from(part.content),
      Buffer.from('\r\n'),
    ]),
    Buffer.from(`--${BOUNDARY}--\r\n`),
  ]);
}

export function fileForm(content: string | Buffer): Buffer {
  return multipart({ name: 'file', filename: 'game.zip', content });
}

export function fakeUpload(
  body: Readable | Buffer,
  headers: Record<string, string> = {},
): Request & { timeoutAfter: number } {
  const stream = Buffer.isBuffer(body) ? Readable.from([body]) : body;
  return Object.assign(stream, {
    headers: { 'content-type': MULTIPART_TYPE, ...headers },
    is: () => 'multipart/form-data',
    complete: false,
    socket: Object.assign(new EventEmitter(), { destroyed: false }),
    timeoutAfter: 0,
    setTimeout(milliseconds: number, onTimeout?: () => void) {
      this.timeoutAfter = milliseconds;
      if (onTimeout) {
        stream.once('timeout', onTimeout);
      }
      return this;
    },
  }) as unknown as Request & { timeoutAfter: number };
}
