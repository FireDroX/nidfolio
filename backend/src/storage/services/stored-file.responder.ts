import { Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { lookup } from 'mime-types';
import { pipeline } from 'node:stream/promises';
import type { StorageService } from './storage.service.js';

const FALLBACK_TYPE = 'application/octet-stream';
const TEXT_TYPE = /^(text\/|application\/(javascript|json|xml|manifest\+json))/;

@Injectable()
export class StoredFileResponder {
  constructor(
    @Inject('StorageService') private readonly storage: StorageService,
  ) {}

  static contentType(key: string): string {
    const type = lookup(key) || FALLBACK_TYPE;
    return TEXT_TYPE.test(type) ? `${type}; charset=utf-8` : type;
  }

  async send(
    request: Request,
    response: Response,
    key: string,
    cacheControl: string,
  ): Promise<void> {
    const { size, etag, lastModified } = await this.storage.stat(key);
    response.set({
      'Cache-Control': cacheControl,
      'Content-Type': StoredFileResponder.contentType(key),
      ETag: `"${etag}"`,
      'Last-Modified': lastModified.toUTCString(),
    });
    if (request.fresh) {
      response.status(304).end();
      return;
    }
    if (request.method === 'HEAD') {
      response.set('Content-Length', String(size)).end();
      return;
    }
    const stream = await this.storage.openStream(key);
    response.set('Content-Length', String(size));
    await pipeline(stream, response).catch(() => response.destroy());
  }
}
