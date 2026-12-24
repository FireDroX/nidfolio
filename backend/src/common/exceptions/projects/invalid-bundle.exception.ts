import { BadRequestException } from '@nestjs/common';
import type { ArchiveException } from '../archives/archive.exception.js';

export class InvalidBundleException extends BadRequestException {
  constructor({ message, code, file }: ArchiveException) {
    super({ message, field: 'file', code, file: file ?? undefined });
  }
}
