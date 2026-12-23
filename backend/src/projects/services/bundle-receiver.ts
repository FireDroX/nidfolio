import { Logger } from '@nestjs/common';
import busboy, { type Busboy } from 'busboy';
import type { Request } from 'express';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { finished, pipeline } from 'node:stream/promises';
import { errorReason } from '../../common/error-reason.js';
import { BundleTooLargeException } from '../../common/exceptions/projects/bundle-too-large.exception.js';
import { InvalidRequestException } from '../../common/exceptions/validation/invalid-request.exception.js';

const FILE_PART = 'file';
const PROJECT_PART = 'project';
export const PROJECT_PART_BYTES = 64 * 1024;
export const FORM_OVERHEAD_BYTES = 128 * 1024;

const logger = new Logger('BundleReceiver');

export interface ReceptionRules {
  maxBytes: number;
  withProject: boolean;
}

export interface ReceivedBundle {
  path: string;
  project: string | null;
}

function invalidFile(message = 'Invalid upload'): InvalidRequestException {
  return new InvalidRequestException(message, FILE_PART);
}

function openForm(
  request: Request,
  { maxBytes, withProject }: ReceptionRules,
): Busboy {
  if (!request.is('multipart/form-data')) {
    throw invalidFile('Expected a multipart form');
  }
  const announced = Number(request.headers['content-length'] ?? 0);
  if (announced > maxBytes + FORM_OVERHEAD_BYTES) {
    throw new BundleTooLargeException();
  }
  try {
    return busboy({
      headers: request.headers,
      limits: {
        fileSize: maxBytes + 1,
        files: 1,
        fields: 1,
        fieldSize: PROJECT_PART_BYTES + 1,
        parts: withProject ? 3 : 2,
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
  { maxBytes, withProject }: ReceptionRules,
): Promise<string | null> {
  return new Promise((resolve, reject) => {
    let saving: Promise<void> | null = null;
    let project: string | null = null;
    let failure: Error | null = null;
    let received = 0;

    const count = (chunk: Buffer) => {
      received += chunk.length;
      if (received > maxBytes + FORM_OVERHEAD_BYTES) {
        fail(new BundleTooLargeException());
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
      stream.once('limit', () => fail(new BundleTooLargeException()));
      saving = pipeline(stream, createWriteStream(path)).catch(
        (error: NodeJS.ErrnoException) =>
          fail(error.syscall ? error : invalidFile()),
      );
    });
    form.on('field', (name, value, { valueTruncated }) => {
      if (!withProject || name !== PROJECT_PART) {
        fail(new InvalidRequestException('Unknown field', name));
      } else if (valueTruncated) {
        fail(new InvalidRequestException('Invalid field', PROJECT_PART));
      } else {
        project = value;
      }
    });
    form.on('filesLimit', () => fail(invalidFile('Invalid field')));
    form.on('fieldsLimit', () =>
      fail(
        new InvalidRequestException(
          'Invalid field',
          withProject ? PROJECT_PART : FILE_PART,
        ),
      ),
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
        } else if (withProject && project === null) {
          reject(new InvalidRequestException('Missing field', PROJECT_PART));
        } else {
          resolve(project);
        }
      });
    });

    finished(request).catch(() => fail(invalidFile('Incomplete upload')));
    request.on('data', count);
    request.pipe(form);
  });
}

export async function withReceivedBundle<T>(
  request: Request,
  rules: ReceptionRules,
  use: (bundle: ReceivedBundle) => Promise<T>,
): Promise<T> {
  const form = openForm(request, rules);
  const directory = await mkdtemp(join(tmpdir(), 'upload-'));
  try {
    const path = join(directory, 'bundle.zip');
    const project = await readForm(request, form, path, rules);
    return await use({ path, project });
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(
      (error: unknown) =>
        logger.error(
          `The temporary folder of an upload could not be removed: ${errorReason(error)}`,
        ),
    );
  }
}
