import type { NestExpressApplication } from '@nestjs/platform-express';
import { createSocket, type Socket } from 'node:dgram';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer, type Server } from 'node:https';
import {
  createServer as createTcpServer,
  type Server as TcpServer,
} from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  type BrowserContext,
  type Download,
  type Frame,
  type Page,
  type Response as BrowserResponse,
} from 'playwright-core';
import { PLATFORM_ROOT } from '../src/common/paths.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { PreviewStore } from '../src/previews/services/preview-store.service.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { close, createCertificate, launch, listen } from './support/browser.js';
import { createTestApp } from './support/create-test-app.js';
import { type DemoContent, openDemoContent } from './support/seed-demos.js';

const FIXTURES = path.resolve(import.meta.dirname, 'fixtures/isolation');
const DOMAIN = 'folio.test';
const SIBLING = `sibling.${DOMAIN}`;
const WITNESS = 'witness.example.test';
const HOSTILE = 'hostileproject01';
const FRIENDLY = 'friendlyproject1';
const DOOMED = 'doomedproject001';
const SESSION = '__Host-accessToken';
const PERMISSIONS = [
  'camera',
  'microphone',
  'geolocation',
  'clipboard-read',
  'clipboard-write',
];
const WASM_ADD =
  '0061736d0100000001070160027f7f017f030201000707010361646400000a09010700200020016a0b';
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
};
const HOSTILE_READY = 'window.ready === true';
const FRIENDLY_READY = 'window.results !== undefined';
const ORBITE_READY = 'Boolean(document.getElementById("action")?.textContent)';
const PAIRS_READY = 'document.querySelector("#board button") !== null';
const READERS = [
  ['the project page', ''],
  ['the full page', '/play'],
];
const ASK_FULL_SCREEN = `document.addEventListener('click', () => {
  document.documentElement.requestFullscreen().then(
    () => { window.fullScreen = 'granted'; },
    () => { window.fullScreen = 'refused'; },
  );
}, { once: true })`;
const REACH_THE_PAGE = `['parent', 'top'].map((name) => {
  try {
    return window[name].document.title;
  } catch (error) {
    return 'refused: ' + error.name;
  }
})`;
const BANNER = `(() => {
  const banner = document.querySelector('.pl-play header');
  const box = banner.getBoundingClientRect();
  const frame = document.querySelector('.pl-play iframe').getBoundingClientRect();
  return {
    top: box.top,
    height: box.height,
    covered: !banner.contains(document.elementFromPoint(box.width / 2, box.height / 2)),
    frameBelow: frame.top >= box.bottom,
    html: banner.innerHTML.replace(/ (hidden|aria-pressed)(="[^"]*")?/g, ''),
  };
})()`;

interface Recorded {
  url: string;
  host: string;
  path: string;
  cookie: string;
}

interface Played {
  context: string;
  audio: string;
  fullscreen: boolean;
}

interface Session {
  context: BrowserContext;
  page: Page;
  downloads: Download[];
  console: string[];
}

function silence(seconds: number): Buffer {
  const rate = 8000;
  const data = rate * seconds;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate, 28);
  header.writeUInt16LE(1, 32);
  header.writeUInt16LE(8, 34);
  header.write('data', 36);
  header.writeUInt32LE(data, 40);
  return Buffer.concat([header, Buffer.alloc(data, 128)]);
}

function readFolder(name: string): Map<string, Buffer> {
  const folder = path.join(FIXTURES, name);
  return new Map(
    readdirSync(folder).map((file) => [
      file,
      readFileSync(path.join(folder, file)),
    ]),
  );
}

const wait = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

describe('isolation of playable projects in Chrome', () => {
  const requests: Recorded[] = [];
  const connections = { preconnect: 0, stun: 0, webTransport: 0 };
  const sessions: Session[] = [];
  let stripFetchMetadata = false;
  let folder: string;
  let content: DemoContent;
  let app: NestExpressApplication;
  let server: Server;
  let witness: Server;
  let preconnect: TcpServer;
  let stun: Socket;
  let webTransport: Socket;
  let site: string;
  let application: string;
  let sibling: string;
  let targets: string[];
  let orbite: Project;
  let paires: Project;

  const project = (publicId: string) =>
    `https://${publicId}.${new URL(site).host}`;

  function record({ headers, url }: IncomingMessage): Recorded {
    const entry = {
      host: headers.host ?? '',
      path: url ?? '',
      url: `https://${headers.host}${url}`,
      cookie: headers.cookie ?? '',
    };
    requests.push(entry);
    return entry;
  }

  const leaks = () =>
    requests
      .filter(({ path: url }) => url.startsWith('/leak/'))
      .map(({ url }) => url.replace(/\?.*$/, ''));

  async function upload(
    publicId: string,
    slug: string,
    files: Map<string, Buffer>,
  ): Promise<void> {
    const { id: portfolioId } = await content.database.manager.findOneByOrFail(
      Portfolio,
      { username: 'firedrox' },
    );
    const bundleKey = `portfolios/${portfolioId}/projects/${publicId}/bundle-test`;
    for (const [name, body] of files) {
      await content.storage.upload(
        `${bundleKey}/${name}`,
        body,
        'application/octet-stream',
      );
    }
    await content.database.manager.insert(Project, {
      publicId,
      portfolioId,
      slug,
      source: 'static',
      name: slug,
      description: {},
      stack: [],
      contributors: [],
      bundleKey,
      bundleBytes: '1',
      position: 10,
    });
  }

  const startBrowser = (ignoreDefaultArgs: string[] = []) =>
    launch(folder, {
      ignoreDefaultArgs,
      geolocation: { latitude: 1, longitude: 1 },
      permissions: PERMISSIONS,
      args: [
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
      ],
    });

  async function open(ignoreDefaultArgs?: string[]): Promise<Session> {
    const context = await startBrowser(ignoreDefaultArgs);
    const page = context.pages()[0];
    const session: Session = { context, page, downloads: [], console: [] };
    context.on('console', (message) => session.console.push(message.text()));
    page.on('download', (download) => session.downloads.push(download));
    sessions.push(session);
    return session;
  }

  async function frameOf(
    page: Page | Frame,
    selector: string,
    ready: string,
  ): Promise<Frame> {
    const element = await page.waitForSelector(selector, { state: 'attached' });
    const frame = (await element.contentFrame())!;
    await frame.waitForFunction(ready);
    return frame;
  }

  const playerFrame = (page: Page, ready: string) =>
    frameOf(page, '[data-pl-player] iframe[src]', ready);

  async function play(
    page: Page,
    address: string,
    ready: string,
  ): Promise<Frame> {
    await page.goto(`${site}/${address}`);
    return playerFrame(page, ready);
  }

  async function restart(page: Page, ready: string): Promise<Frame> {
    await page.click('[data-pl-action="reload"]');
    return playerFrame(page, ready);
  }

  async function control(page: Page): Promise<Frame> {
    await page.goto(`${sibling}/control.html`);
    return frameOf(page, '#control', HOSTILE_READY);
  }

  async function clickUntil(
    frame: Frame,
    selector: string,
    effect: string,
  ): Promise<void> {
    await expect
      .poll(async () => {
        await frame.click(selector);
        return frame.evaluate(`window.${effect} !== undefined`);
      })
      .toBe(true);
  }

  async function gesture<T>(frame: Frame): Promise<T> {
    await clickUntil(frame, '#gesture', 'gestured');
    return frame.evaluate<T>('gestured');
  }

  async function startOrbite(page: Page, frame: Frame): Promise<void> {
    await page.locator('[data-pl-player] iframe').focus();
    await expect
      .poll(async () => {
        await page.keyboard.press('Space');
        return frame.evaluate('document.getElementById("panel").hidden');
      })
      .toBe(true);
  }

  const liveAddress = (page: Page) => page.evaluate<string>('location.href');

  const stored = (page: Page, publicId: string) =>
    page.evaluate<string | null>(`localStorage.getItem('pl-save:${publicId}')`);

  async function countPackets(name: 'stun' | 'webTransport') {
    const socket = createSocket('udp4').on('message', () => {
      connections[name] += 1;
    });
    await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', resolve));
    return socket;
  }

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'isolation-'));
    const tls = createCertificate(folder, [DOMAIN, `*.${DOMAIN}`, WITNESS]);
    let handle = (_request: IncomingMessage, response: ServerResponse) => {
      response.writeHead(503).end();
    };
    server = createServer(tls, (request, response) => {
      record(request);
      if (stripFetchMetadata) {
        for (const header of Object.keys(request.headers)) {
          if (header.startsWith('sec-fetch-')) {
            delete request.headers[header];
          }
        }
      }
      handle(request, response);
    });
    const port = await listen(server);
    site = `https://${DOMAIN}:${port}`;
    application = `https://app.${DOMAIN}:${port}`;

    const hostile = readFolder('hostile');
    const controlFiles = new Map(hostile).set(
      'sw.js',
      Buffer.from('self.addEventListener("fetch", () => {});'),
    );
    controlFiles.set(
      'control.html',
      Buffer.from(
        `<!doctype html><iframe id="control" src="index.html" allow="${PERMISSIONS.join('; ')}"></iframe>`,
      ),
    );
    witness = createServer(tls, (request, response) => {
      const { host, path: url } = record(request);
      const name = url.replace(/\?.*$/, '').slice(1);
      const file = host.startsWith(SIBLING)
        ? controlFiles.get(name)
        : undefined;
      response
        .writeHead(200, {
          'Access-Control-Allow-Origin': '*',
          'Content-Type': (file && TYPES[path.extname(name)]) ?? 'text/plain',
        })
        .end(file ?? 'seen');
    });
    witness.on('upgrade', (request, socket) => {
      record(request);
      socket.destroy();
    });
    const witnessPort = await listen(witness);
    sibling = `https://${SIBLING}:${witnessPort}`;

    preconnect = createTcpServer((socket) => {
      connections.preconnect += 1;
      socket.destroy();
    });
    stun = await countPackets('stun');
    webTransport = await countPackets('webTransport');
    const raw = {
      preconnect: `https://${WITNESS}:${await listen(preconnect)}`,
      stun: `stun:127.0.0.1:${stun.address().port}`,
      webTransport: `https://127.0.0.1:${webTransport.address().port}/`,
    };

    targets = [
      `https://${WITNESS}:${witnessPort}`,
      sibling,
      site,
      application,
      project(FRIENDLY),
    ];
    const settings = Buffer.from(
      `window.targets = ${JSON.stringify(targets)}; window.raw = ${JSON.stringify(raw)}; window.sharedDomain = ${JSON.stringify(DOMAIN)};`,
    );
    hostile.set('targets.js', settings);
    controlFiles.set('targets.js', settings);

    content = await openDemoContent();
    app = await createTestApp({
      origins: {
        app: new URL(application),
        site: new URL(site),
        projects: new URL(site),
      },
    });
    handle = app.getHttpAdapter().getInstance() as typeof handle;

    await upload(HOSTILE, 'hostile', hostile);
    const friendly = readFolder('friendly')
      .set('add.wasm', Buffer.from(WASM_ADD, 'hex'))
      .set('beep.wav', silence(1))
      .set(
        'fancy.woff2',
        readFileSync(
          path.join(
            PLATFORM_ROOT,
            'public/fonts',
            readdirSync(path.join(PLATFORM_ROOT, 'public/fonts')).find((file) =>
              file.endsWith('.woff2'),
            )!,
          ),
        ),
      );
    await upload(FRIENDLY, 'friendly', friendly);
    await upload(DOOMED, 'doomed', friendly);
    const projects = content.database.manager.getRepository(Project);
    orbite = await projects.findOneByOrFail({ slug: 'orbite' });
    paires = await projects.findOneByOrFail({ slug: 'paires' });

    await (await startBrowser()).close();
  }, 120_000);

  beforeEach(() => {
    requests.length = 0;
    stripFetchMetadata = false;
  });

  afterEach(async () => {
    for (const { context } of sessions.splice(0)) {
      await context.close();
    }
  });

  afterAll(async () => {
    const steps = [
      () =>
        Promise.all(sessions.splice(0).map(({ context }) => context.close())),
      () => app?.close(),
      () => close(server),
      () => close(witness),
      () => close(preconnect),
      () => stun && new Promise<void>((resolve) => stun.close(resolve)),
      () =>
        webTransport &&
        new Promise<void>((resolve) => webTransport.close(resolve)),
      async () => {
        for (const publicId of [HOSTILE, FRIENDLY, DOOMED]) {
          await content?.database.manager.delete(Project, { publicId });
        }
        await content?.close();
      },
      () => folder && rmSync(folder, { recursive: true, force: true }),
    ];
    const failures: unknown[] = [];
    for (const step of steps) {
      try {
        await step();
      } catch (error) {
        failures.push(error);
      }
    }
    expect(failures).toEqual([]);
  }, 60_000);

  describe('hostile project', () => {
    const expected = (names: string[]) =>
      targets.flatMap((target) =>
        names.map((name) => `${target}/leak/${name}`),
      );

    it('has probes that all arrive from a page without the policy', async () => {
      const { page } = await open();
      const frame = await control(page);
      const names = await frame.evaluate<string[]>('probeNames');
      const sent = await frame.evaluate<string[]>('runProbes()');
      expect(sent).toEqual(expected(names));
      const missing = () => sent.filter((url) => !leaks().includes(url));
      await wait(1000);
      await expect
        .poll(
          async () => {
            await frame.evaluate(
              `${JSON.stringify(missing())}.forEach(sendProbe)`,
            );
            await wait(1000);
            return missing();
          },
          { timeout: 15_000 },
        )
        .toEqual([]);
    }, 60_000);

    async function navigate(frame: Frame, name: string, url: string) {
      await frame
        .evaluate(`navigate(${JSON.stringify(name)}, ${JSON.stringify(url)})`)
        .catch(() => {});
    }

    it('has navigations that all leave a page without the policy', async () => {
      const { page } = await open();
      const names = await (
        await control(page)
      ).evaluate<string[]>('navigationNames');
      for (const name of names) {
        const frame = await control(page);
        requests.length = 0;
        const url = `${targets[0]}/leak/${name}`;
        await navigate(frame, name, url);
        await expect.poll(leaks, { message: `control ${name}` }).toContain(url);
      }
    }, 60_000);

    describe.each(READERS)('on %s', (_name, suffix) => {
      const reader = `firedrox/projects/hostile${suffix}`;

      it('sends nothing outside its own files', async () => {
        const { page } = await open();
        const frame = await play(page, reader, HOSTILE_READY);
        const names = await frame.evaluate<string[]>('probeNames');
        const address = page.url();
        const sent = await frame.evaluate<string[]>('runProbes()');
        expect(sent).toEqual(expected(names));
        await wait(5000);
        expect(await liveAddress(page)).toBe(address);
        expect(leaks()).toEqual([]);
      }, 60_000);

      it.each([
        ['another domain', () => targets[0]],
        ['a sibling subdomain', () => sibling],
        ['the portfolios', () => site],
        ['the application', () => application],
        ['another project', () => project(FRIENDLY)],
      ])(
        'cannot move its frame to %s',
        async (_name, target) => {
          const { page } = await open();
          let frame = await play(page, reader, HOSTILE_READY);
          const names = await frame.evaluate<string[]>('navigationNames');
          for (const name of names) {
            frame = await play(page, reader, HOSTILE_READY);
            const address = page.url();
            requests.length = 0;
            await navigate(frame, name, `${target()}/leak/${name}`);
            await wait(400);
            expect(await liveAddress(page)).toBe(address);
            expect(leaks(), name).toEqual([]);
          }
        },
        60_000,
      );

      it('opens no window, downloads nothing and leaves its page alone', async () => {
        const ordinary = await open();
        const unrestricted = await control(ordinary.page);
        await gesture(unrestricted);
        await expect.poll(leaks).toContain(`${targets[0]}/leak/popup`);
        await unrestricted.evaluate('download()');
        await expect.poll(() => ordinary.downloads.length).toBeGreaterThan(0);
        await unrestricted
          .evaluate(`void climb(${JSON.stringify(targets[0])})`)
          .catch(() => {});
        await expect.poll(() => ordinary.page.url()).toContain('/leak/');

        requests.length = 0;
        const { page, context, downloads } = await open();
        const frame = await play(page, reader, HOSTILE_READY);
        const address = page.url();
        const gestured = await gesture<{ popup: string | null }>(frame);
        await frame.evaluate('download()');
        await frame
          .evaluate(`void climb(${JSON.stringify(targets[0])})`)
          .catch(() => {});
        await wait(2000);
        expect(await liveAddress(page)).toBe(address);
        expect(gestured.popup).toBeNull();
        expect(context.pages()).toHaveLength(1);
        expect(downloads).toEqual([]);
        expect(leaks()).toEqual([]);
      }, 60_000);

      it('is refused cookies, databases, workers, devices and the clipboard', async () => {
        const ordinary = await open();
        const unrestricted = await control(ordinary.page);
        expect(await unrestricted.evaluate('report()')).toEqual({
          cookieWrite: 'written',
          cookieRead: 'planted=1',
          indexedDB: 'opened',
          serviceWorker: 'registered',
          cacheStorage: 'opened',
          nativeStorage: 'written',
          camera: 'granted',
          microphone: 'granted',
          geolocation: 'granted',
        });
        expect(await gesture(unrestricted)).toMatchObject({
          clipboardWrite: 'written',
          clipboardRead: expect.not.stringContaining('refused') as string,
        });
        requests.length = 0;
        await ordinary.page.goto(`${site}/firedrox`);
        expect(
          requests.find(({ path: url }) => url === '/firedrox')?.cookie,
        ).toContain('planted=1');

        const { page, context } = await open();
        await context.addCookies([
          {
            name: 'shared',
            value: 'from-a-sibling',
            domain: `.${DOMAIN}`,
            path: '/',
            secure: true,
          },
        ]);
        const frame = await play(page, reader, HOSTILE_READY);
        const refused = 'refused: SecurityError';
        expect(await frame.evaluate('report()')).toEqual({
          cookieWrite: refused,
          cookieRead: refused,
          indexedDB: refused,
          serviceWorker: refused,
          cacheStorage: refused,
          nativeStorage: refused,
          camera: refused,
          microphone: refused,
          geolocation: 'refused: 1',
        });
        expect(await gesture(frame)).toMatchObject({
          clipboardWrite: 'refused: NotAllowedError',
          clipboardRead: 'refused: NotAllowedError',
        });
        expect((await context.cookies()).map(({ name }) => name)).toEqual([
          'shared',
        ]);
      }, 60_000);

      it('cannot use the session of the application', async () => {
        const session = {
          name: SESSION,
          value: 'secret-session',
          secure: true,
          httpOnly: true,
          sameSite: 'Lax' as const,
        };
        const sent = () =>
          requests.filter(({ host }) => host === new URL(application).host);

        const ordinary = await open();
        await ordinary.context.addCookies([{ ...session, url: application }]);
        const unrestricted = await control(ordinary.page);
        await unrestricted.evaluate(
          `useSession(${JSON.stringify(application)})`,
        );
        await expect
          .poll(() => sent().filter(({ cookie }) => cookie.includes(SESSION)))
          .not.toHaveLength(0);

        const { page, context } = await open();
        await context.addCookies([{ ...session, url: application }]);
        const frame = await play(page, reader, HOSTILE_READY);
        requests.length = 0;
        await frame.evaluate(`useSession(${JSON.stringify(application)})`);
        await wait(2000);
        expect(await liveAddress(page)).toBe(`${site}/${reader}`);
        expect(sent()).toEqual([]);
        expect(requests.filter(({ cookie }) => cookie !== '')).toEqual([]);
      }, 60_000);
    });

    it('cannot go full screen by itself on the full page, nor reach the page around it', async () => {
      const { page } = await open();
      const ask = async (address: string) => {
        const frame = await play(page, address, HOSTILE_READY);
        await frame.evaluate(ASK_FULL_SCREEN);
        await frame.click('#gesture');
        await frame.waitForFunction('window.fullScreen !== undefined');
        return frame;
      };
      const free = await ask('firedrox/projects/hostile');
      expect(await free.evaluate('window.fullScreen')).toBe('granted');

      const frame = await ask('firedrox/projects/hostile/play');
      expect(await frame.evaluate('window.fullScreen')).toBe('refused');
      expect(await page.evaluate('document.fullscreenElement')).toBeNull();
      const banner = await page.evaluate(BANNER);
      expect(banner).toMatchObject({
        top: 0,
        height: 48,
        covered: false,
        frameBelow: true,
      });
      expect(await frame.evaluate(REACH_THE_PAGE)).toEqual([
        'refused: SecurityError',
        'refused: SecurityError',
      ]);
      await frame.evaluate(
        `document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:-100px;z-index:2147483647;background:red"></div>')`,
      );
      expect(await page.evaluate(BANNER)).toEqual(banner);
    }, 60_000);

    it('keeps the banner on screen in the full screen of the platform', async () => {
      const { page } = await open();
      await play(page, 'firedrox/projects/hostile/play', HOSTILE_READY);
      const banner = await page.evaluate(BANNER);
      await page.click('[data-pl-action="fullscreen"]');
      await page.waitForFunction(
        'document.fullscreenElement?.matches(".pl-play") === true',
      );
      expect(await page.evaluate(BANNER)).toEqual(banner);
    }, 60_000);

    type Prepare = (frame: Frame) => Promise<Frame>;

    const asIs: Prepare = (frame) => Promise.resolve(frame);

    async function measure(
      context: BrowserContext,
      load: () => Promise<Frame>,
    ) {
      const reader = await context.newPage();
      await reader.goto(`${sibling}/control.html`);
      await reader.evaluate('navigator.clipboard.writeText("untouched")');
      const frame = await load();
      await frame.page().bringToFront();
      Object.assign(connections, {
        preconnect: 0,
        stun: 0,
        webTransport: 0,
      });
      await gesture(frame);
      const webRtcOffer = await frame.evaluate<string>('measure()');
      await wait(3000);
      await reader.bringToFront();
      const measured = {
        webRtcOffer,
        preconnect: connections.preconnect,
        webRtcPackets: connections.stun,
        webTransportPackets: connections.webTransport,
        clipboard: await reader.evaluate<string>(
          'navigator.clipboard.readText()',
        ),
      };
      const browser =
        context.browser()?.version() ??
        (await reader.evaluate<string>('navigator.userAgent'));
      await context.close();
      return { browser, measured };
    }

    async function measureWithoutPolicy(prepare = asIs) {
      const { page, context } = await open();
      return measure(context, async () => prepare(await control(page)));
    }

    async function measureInProject(prepare = asIs) {
      const { page, context } = await open();
      const documents: BrowserResponse[] = [];
      page.on('response', (response) => {
        if (
          response.url().startsWith(`${project(HOSTILE)}/`) &&
          response.request().resourceType() === 'document'
        ) {
          documents.push(response);
        }
      });
      return measure(context, async () => {
        const frame = await play(
          page,
          'firedrox/projects/hostile',
          HOSTILE_READY,
        );
        expect(new URL(frame.url()).protocol).toBe('https:');
        expect(
          await documents.at(-1)!.headerValue('connection-allowlist'),
        ).toBe('(response-origin)');
        return prepare(frame);
      });
    }

    it.each([
      ['its page', undefined, /^https:/],
      ['a srcdoc frame it creates', 'srcdoc', /^about:srcdoc$/],
      ['a blob: frame it creates', 'blob', /^blob:/],
    ])(
      'blocks preconnect and WebRTC from %s, but not every way out',
      async (name, kind, address) => {
        const prepare: Prepare = async (frame) => {
          let probed = frame;
          if (kind) {
            await frame.evaluate(`createProbeFrame('${kind}')`);
            probed = await frameOf(frame, `#${kind}-probes`, HOSTILE_READY);
          }
          expect(probed.url()).toMatch(address);
          return probed;
        };
        const withoutPolicy = await measureWithoutPolicy(prepare);
        const inProject = await measureInProject(prepare);
        process.stdout.write(
          `\nMeasured from ${name} in ${inProject.browser}\nMeasured without the policy: ${JSON.stringify(withoutPolicy.measured)}\nMeasured in a project: ${JSON.stringify(inProject.measured)}\n`,
        );
        expect(withoutPolicy.measured.webRtcOffer).toBe('have-local-offer');
        expect(withoutPolicy.measured.preconnect).toBeGreaterThan(0);
        expect(withoutPolicy.measured.webRtcPackets).toBeGreaterThan(0);
        expect(withoutPolicy.measured.webTransportPackets).toBeGreaterThan(0);
        expect(withoutPolicy.measured.clipboard).toBe('written-by-the-project');
        expect(inProject.measured).toEqual({
          webRtcOffer: 'have-local-offer',
          preconnect: 0,
          webRtcPackets: 0,
          webTransportPackets: 0,
          clipboard: 'copied-by-the-project',
        });
      },
      60_000,
    );
  });

  describe('friendly project', () => {
    it('runs modules, its own requests, fonts, WebAssembly, workers and sound', async () => {
      const { page, console: logged } = await open();
      const frame = await play(
        page,
        'firedrox/projects/friendly',
        FRIENDLY_READY,
      );
      expect(await frame.evaluate('results')).toEqual({
        staticImport: 'static',
        dynamicImport: 'dynamic',
        json: 'friendly',
        customHeader: 'friendly',
        ownPage: readFileSync(
          path.join(FIXTURES, 'friendly/index.html'),
          'utf8',
        ),
        font: ['loaded'],
        wasm: 42,
        worker: 42,
        audio: 'canplaythrough',
        savedInHead: null,
        fullscreenEnabled: true,
      });
      await clickUntil(frame, '#play', 'played');
      expect(await frame.evaluate<Played>('played')).toEqual({
        context: 'running',
        audio: 'playing',
        fullscreen: true,
      });
      await page.keyboard.press('a');
      expect(await frame.evaluate('keys')).toContain('a');
      expect(await frame.evaluate('location.hash')).toBe('');
      const known =
        process.platform === 'linux'
          ? "Error with Permissions-Policy header: Unrecognized feature: 'bluetooth'."
          : undefined;
      expect(
        logged.filter((line) => /Unrecognized/i.test(line) && line !== known),
      ).toEqual([]);
    }, 60_000);

    it('keeps its saves through restarts, navigation and reloads', async () => {
      const { page } = await open();
      let frame = await play(
        page,
        'firedrox/projects/friendly',
        FRIENDLY_READY,
      );
      await frame.evaluate(
        'localStorage.setItem("greeting", "hello"); sessionStorage.setItem("visit", "1")',
      );
      frame = await restart(page, FRIENDLY_READY);
      expect(await frame.evaluate('results.savedInHead')).toBe('hello');

      const entries = await frame.evaluate<number>('history.length');
      await frame.evaluate('location.href = "second.html#part"');
      await frame.waitForFunction('window.seen !== undefined');
      expect(await frame.evaluate('seen')).toEqual(['hello', '1', '#part']);
      expect(await frame.evaluate<number>('history.length')).toBe(entries + 1);

      await frame.evaluate('window.before = true; location.reload()');
      await frame.waitForFunction(
        'window.before === undefined && window.seen !== undefined',
      );
      expect(await frame.evaluate('seen')).toEqual(['hello', '1', '#part']);

      await frame.evaluate(
        'localStorage.setItem("last", "kept"); location.reload()',
      );
      await frame.waitForFunction(
        'window.seen !== undefined && localStorage.getItem("last") === "kept"',
      );

      await expect
        .poll(() => stored(page, FRIENDLY))
        .toContain('["last","kept"]');
      await page.reload();
      frame = await playerFrame(page, FRIENDLY_READY);
      expect(await frame.evaluate('results.savedInHead')).toBe('hello');
      expect(await frame.evaluate('sessionStorage.length')).toBe(0);
    }, 60_000);

    it('finds on the full page the save of the project page, and the reverse', async () => {
      const { page } = await open();
      const greeting = 'localStorage.getItem("greeting")';
      const write = async (frame: Frame, text: string) => {
        await frame.evaluate(`localStorage.setItem("greeting", "${text}")`);
        await expect.poll(() => stored(page, FRIENDLY)).toContain(text);
      };
      let frame = await play(
        page,
        'firedrox/projects/friendly',
        FRIENDLY_READY,
      );
      await write(frame, 'from the project page');
      frame = await play(
        page,
        'firedrox/projects/friendly/play',
        FRIENDLY_READY,
      );
      expect(await frame.evaluate(greeting)).toBe('from the project page');
      await write(frame, 'from the full page');
      frame = await play(page, 'firedrox/projects/friendly', FRIENDLY_READY);
      expect(await frame.evaluate(greeting)).toBe('from the full page');
    }, 60_000);

    it('keeps the newer save when the browser goes back to the project page', async () => {
      const { page } = await open(['--disable-back-forward-cache']);
      await play(page, 'firedrox/projects/friendly', FRIENDLY_READY);
      await page.evaluate('window.kept = true');
      await page.click('[data-pl-link]');
      await page.waitForURL(`${site}/firedrox/projects/friendly/play`);
      const full = await playerFrame(page, FRIENDLY_READY);
      await full.evaluate('localStorage.setItem("greeting", "newer")');
      await expect.poll(() => stored(page, FRIENDLY)).toContain('newer');
      await page.goBack({ waitUntil: 'commit' });
      await page.waitForURL(`${site}/firedrox/projects/friendly`, {
        waitUntil: 'commit',
      });
      expect(await page.evaluate('window.kept')).toBe(true);
      const frame = await playerFrame(page, FRIENDLY_READY);
      await frame.waitForFunction(
        'localStorage.getItem("greeting") === "newer"',
      );
      expect(await stored(page, FRIENDLY)).toContain('newer');
    }, 60_000);

    it('carries the largest saves through the address of its frame', async () => {
      const { page } = await open();
      let frame = await play(
        page,
        'firedrox/projects/friendly',
        FRIENDLY_READY,
      );
      const room = 256_000 - JSON.stringify([['big', '']]).length;
      await frame.evaluate(
        `localStorage.setItem("big", "€".repeat(${room})); sessionStorage.setItem("big", "€".repeat(${room}))`,
      );
      expect(
        await frame.evaluate(
          `(() => { try { localStorage.setItem("more", ""); return "stored"; } catch (error) { return error.name; } })()`,
        ),
      ).toBe('QuotaExceededError');
      const lengths =
        '[localStorage.getItem("big")?.length, sessionStorage.getItem("big")?.length]';
      await frame.evaluate('window.before = true; location.reload()');
      await frame.waitForFunction(
        `window.before === undefined && ${FRIENDLY_READY}`,
      );
      expect(await frame.evaluate(lengths)).toEqual([room, room]);
      frame = await restart(page, FRIENDLY_READY);
      expect(await frame.evaluate(lengths)).toEqual([room, room]);
      await expect
        .poll(async () => (await stored(page, FRIENDLY))?.length)
        .toBe(256_000);
    }, 60_000);

    it('starts and keeps the best score of the unmodified Orbite', async () => {
      const { page } = await open();
      let frame = await play(page, 'firedrox/projects/orbite', ORBITE_READY);
      await startOrbite(page, frame);
      await frame.evaluate('localStorage.setItem("orbite.best", "42")');
      await expect
        .poll(() => stored(page, orbite.publicId))
        .toContain('orbite.best');

      await page.reload();
      frame = await playerFrame(page, ORBITE_READY);
      const best = 'document.getElementById("best").textContent';
      expect(await frame.evaluate(best)).toBe('42');
      frame = await restart(page, ORBITE_READY);
      expect(await frame.evaluate(best)).toBe('42');

      const other = await play(page, 'demo/projects/paires', PAIRS_READY);
      expect(await other.evaluate('Object.keys(localStorage)')).toEqual([]);
      expect(await stored(page, paires.publicId)).toBeNull();
    }, 60_000);

    it('starts and keeps the best score of the unmodified Paires', async () => {
      const { page } = await open();
      let frame = await play(page, 'demo/projects/paires', PAIRS_READY);
      await frame.locator('#board button').first().focus();
      await page.keyboard.press('Enter');
      await frame.waitForSelector('#board button.is-open');
      await frame.evaluate('localStorage.setItem("paires.best", "11")');
      await expect
        .poll(() => stored(page, paires.publicId))
        .toContain('paires.best');

      const best = 'document.getElementById("best").textContent';
      await page.reload();
      frame = await playerFrame(page, PAIRS_READY);
      expect(await frame.evaluate(best)).toBe('11 coups');
      frame = await restart(page, PAIRS_READY);
      expect(await frame.evaluate(best)).toBe('11 coups');
    }, 60_000);
  });

  describe('addresses of projects', () => {
    it.each([
      ['with', false],
      ['without', true],
    ])(
      'leads a direct visit to the full page, %s Sec-Fetch headers',
      async (_name, stripped) => {
        stripFetchMetadata = stripped;
        const { page } = await open();
        const address = `${site}/firedrox/projects/orbite/play`;
        const answer = await page.goto(`${project(orbite.publicId)}/`);
        expect(answer!.request().redirectedFrom() !== null).toBe(!stripped);
        await page.waitForURL(address);
        const frame = await playerFrame(page, ORBITE_READY);
        await startOrbite(page, frame);
        expect(page.url()).toBe(address);
      },
      60_000,
    );

    it.each([
      [
        'a hidden project',
        FRIENDLY,
        'friendly',
        () =>
          content.database.manager.update(
            Project,
            { publicId: FRIENDLY },
            { published: false },
          ),
        () =>
          content.database.manager.update(
            Project,
            { publicId: FRIENDLY },
            { published: true },
          ),
      ],
      [
        'a suspended portfolio',
        FRIENDLY,
        'friendly',
        () =>
          content.database.manager.update(
            Portfolio,
            { username: 'firedrox' },
            { status: 'suspended' },
          ),
        () =>
          content.database.manager.update(
            Portfolio,
            { username: 'firedrox' },
            { status: 'published' },
          ),
      ],
      [
        'a deleted project',
        DOOMED,
        'doomed',
        () => content.database.manager.delete(Project, { publicId: DOOMED }),
        () => Promise.resolve(),
      ],
    ])(
      'answers 404 at the next request for %s',
      async (_name, publicId, slug, remove, restore) => {
        const { page } = await open();
        await play(page, `firedrox/projects/${slug}`, FRIENDLY_READY);
        await remove();
        try {
          const [again] = await Promise.all([
            page.waitForResponse((response) =>
              response.url().startsWith(`${project(publicId)}/`),
            ),
            page.click('[data-pl-action="reload"]'),
          ]);
          expect(again.status()).toBe(404);
          for (const file of ['', 'data.json', 'app.js']) {
            const direct = await page.goto(`${project(publicId)}/${file}`);
            expect(direct!.status(), file).toBe(404);
          }
        } finally {
          await restore();
        }
      },
      60_000,
    );

    it('plays a private preview without keeping anything', async () => {
      const { userId } = await content.database.manager.findOneByOrFail(
        Portfolio,
        { username: 'firedrox' },
      );
      const { token } = app
        .get(PreviewStore)
        .create({ userId, templateSlug: null, config: null });
      const { page } = await open();
      let frame = await play(
        page,
        `_preview/${token}/projects/friendly`,
        FRIENDLY_READY,
      );
      const temporary = new URL(frame.url()).origin;
      expect(temporary).not.toBe(project(FRIENDLY));
      await frame.evaluate('localStorage.setItem("greeting", "preview")');
      frame = await restart(page, FRIENDLY_READY);
      expect(await frame.evaluate('results.savedInHead')).toBe('preview');
      expect(await page.evaluate('Object.keys(localStorage)')).toEqual([]);

      const direct = await page.goto(`${temporary}/`);
      expect(direct!.status()).toBe(404);
      expect(await direct!.text()).toBe('Not found');
      expect(page.url()).toBe(`${temporary}/`);
    }, 60_000);
  });
});
