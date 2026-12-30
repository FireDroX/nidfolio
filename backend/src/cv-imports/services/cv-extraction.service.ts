import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { CvTooLargeException } from '../../common/exceptions/cv-imports/cv-too-large.exception.js';
import { UnreadableCvException } from '../../common/exceptions/cv-imports/unreadable-cv.exception.js';
import { withReceivedFile } from '../../common/uploads/file-receiver.js';
import { cleanText } from '../clean-text.js';
import { extractContactDetails } from '../contact-details.js';
import type { CvContents } from '../cv-contents.interface.js';
import { MAX_CV_BYTES, MIN_CV_LETTERS } from '../cv-imports.constants.js';
import { PdfTextReaderService } from './pdf-text-reader.service.js';

@Injectable()
export class CvExtractionService {
  constructor(private readonly reader: PdfTextReaderService) {}

  async extract(request: Request): Promise<CvContents> {
    const { text, urls } = await withReceivedFile(
      request,
      {
        maxBytes: MAX_CV_BYTES,
        textPart: null,
        tooLarge: () => new CvTooLargeException(),
      },
      ({ path }) => this.reader.read(path),
    );
    const cleaned = cleanText(text);
    if ((cleaned.match(/\p{L}/gu)?.length ?? 0) < MIN_CV_LETTERS) {
      throw new UnreadableCvException();
    }
    return extractContactDetails(cleaned, urls);
  }
}
