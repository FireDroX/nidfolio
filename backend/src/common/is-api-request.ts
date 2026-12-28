import type { Request } from 'express';

export function isApiRequest(request: Request): boolean {
  return request.url.startsWith('/api/');
}
