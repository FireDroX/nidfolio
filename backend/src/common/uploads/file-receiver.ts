import { HttpException, Logger } from '@nestjs/common';
import busboy, { type Busboy } from 'busboy';
import type { Request } from 'express';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { finished, pipeline } from 'node:stream/promises';
import { errorReason } from '../error-reason.js';
import { InvalidRequestException } from '../exceptions/validation/invalid-request.exception.js';

const FILE_PART = 'file';
export const TEXT_PART_BYTES = 64 * 1024;
export const FORM_OVERHEAD_BYTES = 128 * 1024;
export const MAX_UPLOAD_MS = 60 * 60 * 1000;
export const STALL_TIMEOUT_MS = 60_000;

const logger = new Logger('FileReceiver');

export interface ReceptionRules {
  maxBytes: number;
  textPart: string | null;
  tooLarge: () => HttpException;
}

export interface ReceivedFile {
  path: string;
  text: string | null;
}

function invalidFile(message = 'Invalid upload'): InvalidRequestException {
  return new InvalidRequestException(message, FILE_PART);
}

function openForm(
  request: Request,
  { maxBytes, textPart, tooLarge }: ReceptionRules,
): Busboy {
  if (!request.is('multipart/form-data')) {
    throw invalidFile('Expected a multipart form');
  }
  const announced = Number(request.headers['content-length'] ?? 0);
  if (announced > maxBytes + FORM_OVERHEAD_BYTES) {
    throw tooLarge();
  }
  try {
    return busboy({
      headers: request.headers,
      limits: {
        fileSize: maxBytes + 1,
        files: 1,
        fields: 1,
        fieldSize: TEXT_PART_BYTES + 1,
        parts: textPart === null ? 2 : 3,
      },
    });
  } catch {
    throw invalidFile();
  }
}

function readForm(
  request: Request,
  form: Busboy,
  path: string,
  { maxBytes, textPart, tooLarge }: ReceptionRules,
): Promise<string | null> {
  return new Promise((resolve, reject) => {
    let saving: Promise<void> | null = null;
    let text: string | null = null;
    let failure: Error | null = null;
    let received = 0;

    const count = (chunk: Buffer) => {
      received += chunk.length;
      if (received > maxBytes + FORM_OVERHEAD_BYTES) {
        fail(tooLarge());
      }
    };
    const fail = (error: Error) => {
      if (failure) {
        return;
      }
      failure = error;
      request.off('data', count);
      request.unpipe(form);
      request.resume();
      process.nextTick(() => form.destroy());
    };

    form.on('file', (name, stream) => {
      if (name !== FILE_PART) {
        stream.on('error', () => undefined).resume();
        fail(new InvalidRequestException('Unknown field', name));
        return;
      }
      stream.once('limit', () => fail(tooLarge()));
      saving = pipeline(stream, createWriteStream(path)).catch(
        (error: NodeJS.ErrnoException) =>
          fail(error.syscall ? error : invalidFile()),
      );
    });
    form.on('field', (name, value, { valueTruncated }) => {
      if (name !== textPart) {
        fail(new InvalidRequestException('Unknown field', name));
      } else if (valueTruncated) {
        fail(new InvalidRequestException('Invalid field', name));
      } else {
        text = value;
      }
    });
    form.on('filesLimit', () => fail(invalidFile('Invalid field')));
    form.on('fieldsLimit', () =>
      fail(new InvalidRequestException('Invalid field', textPart ?? FILE_PART)),
    );
    form.on('partsLimit', () => fail(invalidFile()));
    form.on('error', () => fail(invalidFile()));
    form.once('close', () => {
      void Promise.resolve(saving).then(() => {
        request.off('data', count);
        if (failure) {
          reject(failure);
        } else if (saving === null) {
          reject(invalidFile('Missing field'));
        } else if (textPart !== null && text === null) {
          reject(new InvalidRequestException('Missing field', textPart));
        } else {
          resolve(text);
        }
      });
    });

    finished(request).catch(() => fail(invalidFile('Incomplete upload')));
    request.on('data', count);
    request.pipe(form);
  });
}

export async function withReceivedFile<T>(
  request: Request,
  rules: ReceptionRules,
  use: (received: ReceivedFile) => Promise<T>,
): Promise<T> {
  const form = openForm(request, rules);
  const directory = await mkdtemp(join(tmpdir(), 'upload-'));
  try {
    const path = join(directory, 'received');
    request.setTimeout(STALL_TIMEOUT_MS, () => request.destroy());
    const text = await readForm(request, form, path, rules);
    request.setTimeout(0);
    return await use({ path, text });
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(
      (error: unknown) =>
        logger.error(
          `The temporary folder of an upload could not be removed: ${errorReason(error)}`,
        ),
    );
  }
}
