import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { CvTooLargeException } from '../../common/exceptions/cv-imports/cv-too-large.exception.js';
import { withReceivedFile } from '../../common/uploads/file-receiver.js';
import type { CvContents } from '../cv-contents.interface.js';
import { MAX_CV_BYTES } from '../cv-imports.constants.js';
import { PdfTextReaderService } from './pdf-text-reader.service.js';

@Injectable()
export class CvExtractionService {
  constructor(private readonly reader: PdfTextReaderService) {}

  async extract(request: Request): Promise<CvContents> {
    return withReceivedFile(
      request,
      {
        maxBytes: MAX_CV_BYTES,
        textPart: null,
        tooLarge: () => new CvTooLargeException(),
      },
      ({ path }) => this.reader.read(path),
    );
  }
}
