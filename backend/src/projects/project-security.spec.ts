import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PLATFORM_ROOT } from '../common/paths.js';
import { PROJECT_SANDBOX, writeProjectHeaders } from './project-security.js';

const ORIGIN = 'https://abcdefgh12345678.example.org';
const FEATURES = [
  'camera',
  'microphone',
  'geolocation',
  'clipboard-read',
  'clipboard-write',
  'display-capture',
  'usb',
  'serial',
  'hid',
  'bluetooth',
  'midi',
  'payment',
];

describe('writeProjectHeaders', () => {
  const headers = writeProjectHeaders({
    origin: ORIGIN,
    ancestors: 'https://example.org',
    preview: false,
    fetchMetadata: true,
  });

  it('only lets a project reach itself, data: and blob:', () => {
    expect(headers['Content-Security-Policy']).toBe(
      `default-src ${ORIGIN} data: blob: 'unsafe-inline' 'unsafe-eval'; object-src 'none'; base-uri ${ORIGIN}; form-action ${ORIGIN}; frame-ancestors https://example.org; sandbox allow-scripts allow-forms allow-modals allow-pointer-lock`,
    );
  });

  it('denies the devices and the clipboard', () => {
    expect(headers['Permissions-Policy']).toBe(
      FEATURES.map((feature) => `${feature}=()`).join(', '),
    );
  });

  it('opens its files to the opaque origin only, without credentials', () => {
    expect(headers).toEqual({
      'Content-Security-Policy': expect.any(String) as string,
      'Permissions-Policy': expect.any(String) as string,
      'Connection-Allowlist': '(response-origin)',
      'Access-Control-Allow-Origin': '*',
      'X-DNS-Prefetch-Control': 'off',
      'Origin-Agent-Cluster': '?1',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    });
  });

  it.each([
    ['a published project', false],
    ['a preview', true],
  ])(
    'leaves the connection allowlist out without fetch metadata for %s',
    (_name, preview) => {
      const without = writeProjectHeaders({
        origin: ORIGIN,
        ancestors: 'https://example.org',
        preview,
        fetchMetadata: false,
      });
      expect(without).not.toHaveProperty('Connection-Allowlist');
      expect(without['Content-Security-Policy']).toBe(
        headers['Content-Security-Policy'],
      );
    },
  );

  it('keeps a preview out of search engines', () => {
    expect(
      writeProjectHeaders({
        origin: ORIGIN,
        ancestors: 'https://example.org https://app.example.org',
        preview: true,
        fetchMetadata: true,
      })['X-Robots-Tag'],
    ).toBe('noindex, nofollow');
  });

  it('never gives a project its own origin back', () => {
    expect(PROJECT_SANDBOX).not.toMatch(
      /same-origin|popups|downloads|top-navigation/,
    );
  });

  it('is the sandbox of the player', () => {
    const partial = readFileSync(
      path.join(PLATFORM_ROOT, 'partials/platform/project-player.liquid'),
      'utf8',
    );
    expect(/<iframe [^>]*sandbox="([^"]*)"/.exec(partial)?.[1]).toBe(
      PROJECT_SANDBOX,
    );
  });
});
