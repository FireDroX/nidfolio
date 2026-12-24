import { Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { lookup } from 'mime-types';
import type { Duplex } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { StorageService } from './storage.service.js';

const FALLBACK_TYPE = 'application/octet-stream';
const TEXT_TYPE = /^(text\/|application\/(javascript|json|xml|manifest\+json))/;

export interface ContentRewrite {
  version: string;
  create: () => Duplex;
}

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
    rewrite?: ContentRewrite,
  ): Promise<void> {
    const { size, etag, lastModified } = await this.storage.stat(key);
    response.set({
      'Cache-Control': cacheControl,
      'Content-Type': StoredFileResponder.contentType(key),
      ETag: rewrite ? `"${etag}-${rewrite.version}"` : `"${etag}"`,
      ...(!rewrite && { 'Last-Modified': lastModified.toUTCString() }),
    });
    if (request.fresh) {
      response.status(304).end();
      return;
    }
    const length = rewrite ? {} : { 'Content-Length': String(size) };
    if (request.method === 'HEAD') {
      response.set(length).end();
      return;
    }
    const stream = await this.storage.openStream(key);
    response.set(length);
    const sent = rewrite
      ? pipeline(stream, rewrite.create(), response)
      : pipeline(stream, response);
    await sent.catch(() => response.destroy());
  }
}
