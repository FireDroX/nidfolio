import { Liquid } from 'liquidjs';
import { readdirSync, readFileSync } from 'node:fs';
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

  it('leaves the connection allowlist out without fetch metadata', () => {
    const without = writeProjectHeaders({
      origin: ORIGIN,
      ancestors: 'https://example.org',
      fetchMetadata: false,
    });
    expect(without).not.toHaveProperty('Connection-Allowlist');
    expect(without['Content-Security-Policy']).toBe(
      headers['Content-Security-Policy'],
    );
  });

  it('never gives a project its own origin back', () => {
    expect(PROJECT_SANDBOX).not.toMatch(
      /same-origin|popups|downloads|top-navigation/,
    );
  });

  const engine = new Liquid({
    partials: path.join(PLATFORM_ROOT, 'partials'),
    extname: '.liquid',
    outputEscape: 'escape',
  });

  async function playerFrame(fullscreen: boolean): Promise<string> {
    const html = (await engine.parseAndRender(
      `{% render 'platform/project-frame', project: project${fullscreen ? ', fullscreen: true' : ''} %}`,
      { project: { player_url: `${ORIGIN}/`, player_title: 'Game' } },
      { globals: { platform: {} } },
    )) as string;
    return /<iframe [^>]*>/.exec(html)![0];
  }

  it.each([
    ['the project page', true],
    ['the full page', false],
  ])('is the sandbox of the player on %s', async (_name, fullscreen) => {
    const frame = await playerFrame(fullscreen);
    expect(/sandbox="([^"]*)"/.exec(frame)?.[1]).toBe(PROJECT_SANDBOX);
    expect(frame).toContain(' referrerpolicy="no-referrer"');
  });

  it('gives the player of the project page three permissions', async () => {
    expect(await playerFrame(true)).toContain(
      ' allow="fullscreen; gamepad; autoplay" ',
    );
  });

  it('does not let a project go full screen by itself on the full page', async () => {
    expect(await playerFrame(false)).toContain(' allow="gamepad; autoplay" ');
  });

  it('has one frame for both players, and one for the home page example', () => {
    const frames = readdirSync(PLATFORM_ROOT, {
      recursive: true,
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile() && /\.(liquid|js)$/.test(entry.name))
      .flatMap(({ parentPath, name }) =>
        [
          ...readFileSync(path.join(parentPath, name), 'utf8').matchAll(
            /<iframe\b|createElement\(["']iframe/g,
          ),
        ].map(() => name),
      );
    expect(frames.toSorted()).toEqual([
      'landing.liquid',
      'project-frame.liquid',
    ]);
  });
});
