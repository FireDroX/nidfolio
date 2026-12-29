import type { Response } from 'express';
import { ROBOTS_POLICY } from '../common/variables.global.js';

export const PREVIEW_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': ROBOTS_POLICY,
};

interface PagePolicy {
  appOrigin: string;
  nonce?: string;
  frameOrigin?: string | null;
  frameAncestors?: string;
}

export function writePagePolicy({
  appOrigin,
  nonce,
  frameOrigin,
  frameAncestors = appOrigin,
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
    `frame-ancestors ${frameAncestors}`,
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
