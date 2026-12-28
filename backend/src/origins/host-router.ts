import type { NextFunction, Request, RequestHandler, Response } from 'express';
import helmet from 'helmet';
import {
  PROJECTS_ROUTE,
  PUBLIC_ID_PATTERN,
  ROBOTS_POLICY,
  SITE_ROUTE,
} from '../common/variables.global.js';
import type { Origins } from './origins.interface.js';

const NOT_FOUND = { error: 'Not found' };
const TRANSPORT_POLICY = 'max-age=31536000';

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
  const isSecure = [origins.app, origins.site, origins.projects].every(
    ({ protocol }) => protocol === 'https:',
  );

  return (request: Request, response: Response, next: NextFunction): void => {
    const hostname = readHostname(request.headers.host);
    const isPath = request.url.startsWith('/');
    const notFound = () => {
      response.status(404).json(NOT_FOUND);
    };

    if (isSecure) {
      response.setHeader('Strict-Transport-Security', TRANSPORT_POLICY);
    }

    if (hostname !== origins.site.hostname || !origins.isProduction) {
      response.setHeader('X-Robots-Tag', ROBOTS_POLICY);
    }

    if (hostname === origins.site.hostname) {
      if (!isPath) {
        notFound();
        return;
      }
      request.url = `/${SITE_ROUTE}${request.url}`;
      next();
    } else if (hostname === origins.app.hostname) {
      if (!request.url.startsWith('/api/')) {
        notFound();
        return;
      }
      appSecurity(request, response, next);
    } else {
      const publicId = readPublicId(hostname, origins);
      if (!isPath || publicId === null) {
        notFound();
        return;
      }
      request.url = `/${PROJECTS_ROUTE}/${publicId}${request.url}`;
      next();
    }
  };
}
