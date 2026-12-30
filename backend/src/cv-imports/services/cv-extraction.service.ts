import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { CvTooLargeException } from '../../common/exceptions/cv-imports/cv-too-large.exception.js';
import { InvalidRequestException } from '../../common/exceptions/validation/invalid-request.exception.js';
import { withReceivedFile } from '../../common/uploads/file-receiver.js';
import type { CvContents } from '../cv-contents.interface.js';
import { MAX_CV_BYTES } from '../cv-imports.constants.js';
import { PdfTextReaderService } from './pdf-text-reader.service.js';

const CONSENT_PART = 'consent';

@Injectable()
export class CvExtractionService {
  constructor(private readonly reader: PdfTextReaderService) {}

  async extract(request: Request): Promise<CvContents> {
    return withReceivedFile(
      request,
      {
        maxBytes: MAX_CV_BYTES,
        textPart: CONSENT_PART,
        tooLarge: () => new CvTooLargeException(),
      },
      ({ path, text }) => {
        if (text !== 'true') {
          throw new InvalidRequestException('Invalid field', CONSENT_PART);
        }
        return this.reader.read(path);
      },
    );
  }
}
