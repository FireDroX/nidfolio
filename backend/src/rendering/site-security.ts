import type { Response } from 'express';

interface PagePolicy {
  appOrigin: string;
  nonce?: string;
  frameOrigin?: string | null;
}

export function writePagePolicy({
  appOrigin,
  nonce,
  frameOrigin,
}: PagePolicy): string {
  return [
    "default-src 'none'",
    "script-src 'self'",
    nonce ? `style-src 'self' 'nonce-${nonce}'` : "style-src 'self'",
    "img-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    `frame-src ${frameOrigin ?? "'none'"}`,
    "form-action 'none'",
    "base-uri 'none'",
    `frame-ancestors ${appOrigin}`,
  ].join('; ');
}

export function setSiteHeaders(response: Response, policy: PagePolicy): void {
  response.set({
    'Content-Security-Policy': writePagePolicy(policy),
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Content-Type-Options': 'nosniff',
  });
}
