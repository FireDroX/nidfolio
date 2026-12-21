import type { NextFunction, Request, RequestHandler, Response } from 'express';
import helmet from 'helmet';
import {
  PROJECTS_ROUTE,
  PUBLIC_ID_PATTERN,
  SITE_ROUTE,
} from '../common/variables.global.js';
import type { Origins } from './origins.interface.js';

const NOT_FOUND = { error: 'Not found' };

function readHostname(header: string | undefined): string {
  return (header ?? '').toLowerCase().replace(/:\d+$/, '');
}

function readPublicId(hostname: string, origins: Origins): string | null {
  const suffix = `.${origins.projects.hostname}`;
  if (!hostname.endsWith(suffix)) {
    return null;
  }
  const publicId = hostname.slice(0, -suffix.length);
  return PUBLIC_ID_PATTERN.test(publicId) ? publicId : null;
}

export function createHostRouter(origins: Origins): RequestHandler {
  const appSecurity = helmet();

  return (request: Request, response: Response, next: NextFunction): void => {
    const hostname = readHostname(request.headers.host);
    const publicId = readPublicId(hostname, origins);
    const isPath = request.url.startsWith('/');

    if (isPath && hostname === origins.site.hostname) {
      request.url = `/${SITE_ROUTE}${request.url}`;
      next();
    } else if (isPath && publicId !== null) {
      request.url = `/${PROJECTS_ROUTE}/${publicId}${request.url}`;
      next();
    } else if (
      hostname === origins.app.hostname &&
      request.url.startsWith('/api/')
    ) {
      appSecurity(request, response, next);
    } else {
      response.status(404).json(NOT_FOUND);
    }
  };
}
