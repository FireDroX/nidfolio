import type { Response } from 'express';
import type { Origins } from '../origins/origins.interface.js';
import type { Locale } from '../portfolios/entities/localized-text.js';
import { PAGE_CACHE_CONTROL } from './rendering.constants.js';
import { setSiteHeaders } from './site-security.js';

export function sendProductPage(
  response: Response,
  origins: Origins,
  locale: Locale,
  html: string,
  frameOrigin: string | null = null,
): void {
  setSiteHeaders(response, { appOrigin: origins.app.origin, frameOrigin });
  response.vary('Accept-Language');
  response
    .set({
      'Cache-Control': PAGE_CACHE_CONTROL,
      'Content-Language': locale,
    })
    .type('html')
    .send(html);
}
