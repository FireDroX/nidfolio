import { Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { PageNotFoundException } from '../../common/exceptions/rendering/page-not-found.exception.js';
import type { Origins } from '../../origins/origins.interface.js';
import { StoredFileResponder } from '../../storage/services/stored-file.responder.js';
import { setSiteHeaders } from '../site-security.js';

export const IMAGE_KEY = /\.(avif|gif|jpe?g|png|webp)$/;

@Injectable()
export class SiteImagesService {
  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly files: StoredFileResponder,
  ) {}

  async send(
    request: Request,
    response: Response,
    key: string | null,
    cacheControl: string,
    headers: Record<string, string> = {},
  ): Promise<void> {
    if (key === null || !IMAGE_KEY.test(key)) {
      throw new PageNotFoundException();
    }
    setSiteHeaders(response, { appOrigin: this.origins.app.origin });
    response.set(headers);
    await this.files.send(request, response, key, cacheControl);
  }
}
