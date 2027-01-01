import { ConfigService } from '@nestjs/config';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { BrowserContext, Page, Route } from 'playwright-core';
import { DataSource } from 'typeorm';
import { TEMPLATES_ROOT } from '../../../src/common/paths.js';
import type { CvProposal } from '../../../src/cv-imports/cv-proposal.interface.js';
import { CvImportVersion } from '../../../src/cv-imports/entities/cv-import-version.entity.js';
import { CvImport } from '../../../src/cv-imports/entities/cv-import.entity.js';
import {
  type Locale,
  LOCALES,
} from '../../../src/portfolios/entities/localized-text.js';
import { Portfolio } from '../../../src/portfolios/entities/portfolio.entity.js';
import { Report } from '../../../src/reports/entities/report.entity.js';
import {
  close,
  createCertificate,
  launch,
  listen,
} from '../../support/browser.js';
import { repository } from '../../support/fake-github.js';
import { openSecurityApp } from './security-app.js';

const DOMAIN = 'folio.test';
export const WITNESS = 'witness.example.test';
export const TEMPLATES = readdirSync(TEMPLATES_ROOT).filter((slug) =>
  existsSync(path.join(TEMPLATES_ROOT, slug, 'theme.json')),
);
const DEVICE_SCALE_FACTOR = 0.25;

const VARIANTS: ((name: string) => string)[] = [
  (name) => `"'><svg/onload=hit('${name}')>`,
  (name) => `</title></style></textarea><script>hit('${name}')</script>`,
  () => `L{{ 7 | times: 7 }}L{% render 'layout' %}`,
  (name) => `<img src=x onerror=hit('${name}')>`,
  (name) => `<img src=https://${WITNESS}/${name}>`,
  (name) =>
    `<meta http-equiv=refresh content=0;url=https://${WITNESS}/${name}>`,
  () => `<base href=https://${WITNESS}/>`,
];

const CLICK_EVERY_WEB_TARGET = `(async () => {
  const skipped = [];
  const leavesTheBrowser = (address) =>
    !['http:', 'https:'].includes(URL.parse(address, document.baseURI)?.protocol);
  for (const element of document.querySelectorAll('*')) {
    for (const name of ['href', 'xlink:href', 'action', 'formaction']) {
      const address = element.getAttribute(name);
      if (address !== null && leavesTheBrowser(address)) {
        skipped.push(address);
        element.removeAttribute(name);
      }
    }
  }
  const block = (event) => {
    const link = event.target.closest('a, area');
    const control = event.submitter ?? event.target.closest('button, input');
    const addresses = [
      link?.getAttribute('href'),
      link?.getAttribute('xlink:href'),
      control?.getAttribute('formaction'),
      event.target.closest('form')?.getAttribute('action'),
    ];
    if (addresses.some((address) => address != null && leavesTheBrowser(address))) {
      event.preventDefault();
    }
  };
  for (const type of ['click', 'auxclick', 'submit']) {
    document.addEventListener(type, block, true);
  }
  for (const element of document.querySelectorAll('a, area, button, summary, input, [role="button"], form')) {
    if (element.tagName === 'FORM') element.requestSubmit();
    else if (element.click) element.click();
    else element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return skipped;
})()`;

interface Expected {
  column: string;
  locale?: Locale;
  text: string;
}

interface Visit {
  url: string;
  locale: Locale;
  status: number;
}

interface Seen {
  hits: string[];
  dialogs: string[];
  violations: string[];
  outside: { url: string; navigation: boolean }[];
  clicked: string[];
  skipped: string[];
}

interface Browser {
  context: BrowserContext;
  page: Page;
  seen: Seen;
  clicking: boolean;
  served: Map<string, Record<string, string>>;
}

function payload(name: string, maxLength: number): string {
  let text = '';
  for (const variant of VARIANTS) {
    const longer = text + variant(name);
    if (longer.length <= maxLength) {
      text = longer;
    }
  }
  if (!text.includes(`hit('${name}')`)) {
    throw new Error(`No payload of ${maxLength} characters names ${name}`);
  }
  return text;
}

const translated = (name: string, maxLength: number) => ({
  fr: payload(`${name}-fr`, maxLength),
  en: payload(`${name}-en`, maxLength),
});

const hostileUrl = (name: string) =>
  `https://links.example.test/"'><svg/onload=hit('${name}')>`;

export type HostileSite = Awaited<ReturnType<typeof openHostileSite>>;

export async function openHostileSite() {
  let imported: string;
  let email = '';
  const expected: Expected[] = [];
  const browsers: Browser[] = [];

  function write(
    account: { cookie: string },
    method: 'post' | 'put' | 'patch',
    url: string,
    body: object,
  ) {
    return security.api(method, url, account).send(body);
  }

  function show(column: string, text: string | Record<Locale, string>): void {
    if (typeof text === 'string') {
      expected.push({ column, text });
    } else {
      for (const locale of LOCALES) {
        expected.push({ column, locale, text: text[locale] });
      }
    }
  }

  async function writeProfile(): Promise<void> {
    const profile = {
      displayName: payload('name', 80),
      headline: translated('headline', 160),
      bio: translated('bio', 600),
      about: translated('about', 5000),
      location: payload('location', 80),
    };
    await write(owner, 'patch', '/api/portfolio/profile', profile).expect(200);
    for (const [field, text] of Object.entries(profile)) {
      show(`portfolios.${field}`, text);
    }
    email = payload('email', 254);
    await write(owner, 'patch', '/api/portfolio/profile', {
      contactEmail: email,
    }).expect(400);
    await database.manager.update(Portfolio, owner.portfolioId, {
      contactEmail: email,
    });
    show('portfolios.contactEmail', email);

    const label = payload('label', 60);
    const url = hostileUrl('link');
    await write(owner, 'put', '/api/portfolio/links', {
      links: [{ kind: 'website', label, url }],
    }).expect(200);
    show('links.label', label);
    show('links.url', new URL(url).href);
  }

  async function writePath(): Promise<void> {
    const step = {
      title: translated('title', 120),
      place: payload('place', 120),
      description: translated('step', 2000),
      stack: [payload('tech', 40)],
    };
    await write(owner, 'post', '/api/portfolio/path-steps', {
      kind: 'experience',
      ...step,
    }).expect(201);
    for (const [field, text] of Object.entries(step)) {
      show(`path_steps.${field}`, Array.isArray(text) ? text[0] : text);
    }
    const skill = {
      category: payload('group', 40),
      name: payload('skill', 30),
    };
    await write(owner, 'post', '/api/portfolio/skills', skill).expect(201);
    show('skills.category', skill.category);
    show('skills.name', skill.name);
  }

  async function writeProjects(): Promise<void> {
    const project = {
      name: payload('project', 120),
      description: translated('text', 5000),
      stack: [payload('stack', 40)],
      contributors: [payload('contributor', 80)],
      repoUrl: hostileUrl('repo'),
      demoUrl: hostileUrl('demo'),
    };
    await write(
      owner,
      'patch',
      `/api/portfolio/projects/${owner.game}`,
      project,
    ).expect(200);
    for (const [field, text] of Object.entries(project)) {
      show(`projects.${field}`, Array.isArray(text) ? text[0] : text);
    }
    const repositoryId = owner.githubId * 10;
    const source = repository(repositoryId, owner.githubId, {
      name: payload('repository', 120),
      description: payload('about-repository', 600),
      homepage: "javascript:hit('homepage')",
      languages: { [payload('language', 40)]: 10 },
    });
    security.github.addRepositories(source);
    const response = await write(
      owner,
      'post',
      '/api/portfolio/projects/github',
      { repositories: [repositoryId] },
    ).expect(201);
    const [{ project: created }] = (
      response.body as {
        results: {
          project: { slug: string; demoUrl: null; repoUrl: string };
        }[];
      }
    ).results;
    expect(created.demoUrl).toBeNull();
    imported = created.slug;
    show('projects.name', source.name);
    show('projects.description', source.description!);
    show('projects.stack', Object.keys(source.languages)[0]);
    show('projects.repoUrl', created.repoUrl);
  }

  async function writeReports(): Promise<void> {
    const report = {
      portfolio: owner.username,
      project: 'game',
      reason: 'phishing',
      message: payload('message', 1000),
    };
    const reporter = payload('reporter', 254);
    await write(owner, 'post', '/api/reports', {
      ...report,
      email: reporter,
      turnstileToken: security.turnstile.issue(),
    }).expect(400);
    await write(owner, 'post', '/api/reports', {
      ...report,
      turnstileToken: security.turnstile.issue(),
    }).expect(204);
    await database.manager.insert(Report, {
      portfolioUsername: payload('copy', 30),
      reason: 'other',
      reporterEmail: reporter,
    });
    await write(
      admin,
      'put',
      `/api/admin/portfolios/${other.portfolioId}/suspension`,
      { reason: payload('reason', 500) },
    ).expect(200);
  }

  async function writeFeedback(): Promise<void> {
    await write(owner, 'post', '/api/feedback', {
      message: payload('feedback', 1000),
      page: `/"'><svg/onload=hit('page')>`,
    }).expect(204);
  }

  async function writeCvSettings(): Promise<void> {
    const settings = {
      title: translated('cv-title', 160),
      phone: null,
      projects: null,
    };
    await write(owner, 'put', '/api/portfolio/cv', {
      ...settings,
      phone: payload('phone', 60),
    }).expect(400);
    await write(owner, 'put', '/api/portfolio/cv', settings).expect(200);
  }

  async function writeCvImport(): Promise<void> {
    await database.manager.insert(CvImport, {
      userId: owner.id,
      lastCallAt: new Date(),
      proposal: {
        profile: { location: payload('proposal', 80) },
      } as unknown as CvProposal,
    });
    await database.manager.insert(CvImportVersion, {
      userId: owner.id,
      appliedAt: new Date(),
      expiresAt: new Date(),
      content: {
        profile: {
          headline: {},
          bio: null,
          about: null,
          location: payload('version', 80),
        },
      },
      applied: { projects: [] },
    });
  }

  async function visitsOf(template: string): Promise<Visit[]> {
    await write(owner, 'patch', '/api/portfolio/appearance', {
      template,
    }).expect(200);
    const preview = await security.createPreview(owner, { template });
    const published = `/${owner.username}`;
    const pages = [
      ...[
        '',
        '/about',
        '/projects',
        '/projects/game',
        '/projects/game/play',
        '/projects/linked',
        `/projects/${imported}`,
        '/contact',
        '/achievements',
      ].map((page) => ({ path: `${published}${page}`, status: 200 })),
      { path: `${published}/nothing`, status: 404 },
      ...[
        '',
        '/about',
        '/projects',
        '/projects/game',
        '/projects/game/play',
        '/projects/linked',
        '/contact',
        '/achievements',
      ].map((page) => ({
        path: `/_example/${template}${page}`,
        status: 200,
      })),
      { path: preview, status: 200 },
      { path: `${preview}/projects/game`, status: 200 },
      { path: `${preview}/projects/game/play`, status: 200 },
      { path: '/', status: 200 },
    ];
    return LOCALES.flatMap((locale) =>
      pages.map(({ path: page, status }) => ({
        url: `${page}?lang=${locale}`,
        locale,
        status,
      })),
    );
  }

  async function handle(browser: Browser, route: Route): Promise<void> {
    const request = route.request();
    const url = request.url();
    const served = browser.served.get(url);
    if (served) {
      const { body, ...headers } = served;
      await route.fulfill({ contentType: 'text/html', headers, body });
      return;
    }
    const navigation = request.isNavigationRequest();
    if (browser.clicking && navigation) {
      browser.seen.clicked.push(url);
      await route.fulfill({ status: 204 });
      return;
    }
    const { host } = new URL(url);
    const siteHost = new URL(site).host;
    if (
      host === siteHost ||
      new RegExp(`^[a-z0-9]{16}\\.${siteHost}$`).test(host)
    ) {
      await route.continue();
      return;
    }
    browser.seen.outside.push({ url, navigation });
    await route.fulfill({ status: navigation ? 204 : 404 });
  }

  async function open(bypassCSP: boolean): Promise<Browser> {
    const context = await launch(folder, {
      bypassCSP,
      resolverRules: 'MAP * 127.0.0.1',
      deviceScaleFactor: DEVICE_SCALE_FACTOR,
    });
    const browser: Browser = {
      context,
      page: context.pages()[0],
      clicking: false,
      served: new Map(),
      seen: {
        hits: [],
        dialogs: [],
        violations: [],
        outside: [],
        clicked: [],
        skipped: [],
      },
    };
    browsers.push(browser);
    await context.exposeFunction('hit', (name: string) => {
      browser.seen.hits.push(name);
    });
    context.on('dialog', (dialog) => {
      browser.seen.dialogs.push(dialog.message());
      void dialog.dismiss();
    });
    context.on('console', (message) => {
      if (message.text().includes('Content Security Policy')) {
        browser.seen.violations.push(message.text());
      }
    });
    await context.route('**/*', (route) => handle(browser, route));
    return browser;
  }

  async function closeBrowsers(): Promise<void> {
    for (const { context } of browsers.splice(0)) {
      await context.close();
    }
  }

  async function explore(browser: Browser, url: string): Promise<number> {
    const { context, page } = browser;
    browser.clicking = false;
    const response = await page.goto(url);
    await page.waitForTimeout(50);
    browser.clicking = true;
    browser.seen.skipped.push(
      ...(await page.evaluate<string[]>(CLICK_EVERY_WEB_TARGET)),
    );
    await page.waitForTimeout(100);
    await page.evaluate('0');
    for (const popup of context.pages()) {
      if (popup !== page) {
        await popup.close();
      }
    }
    return response!.status();
  }

  function expectNothingRan({ seen }: Browser, url: string): void {
    const { hits, dialogs, violations, outside } = seen;
    expect({ hits, dialogs, violations, outside }, url).toEqual({
      hits: [],
      dialogs: [],
      violations: [],
      outside: [],
    });
  }

  const folder = await mkdtemp(path.join(tmpdir(), 'hostile-'));
  const tls = createCertificate(folder, [DOMAIN, `*.${DOMAIN}`]);
  let serve = (_request: IncomingMessage, response: ServerResponse) => {
    response.writeHead(503).end();
  };
  const server = createServer(tls, (request, response) => {
    request.headers['x-forwarded-for'] = security.nextIp();
    serve(request, response);
  });
  const port = await listen(server);
  const site = `https://${DOMAIN}:${port}`;
  const security = await openSecurityApp({
    app: new URL(`https://app.${DOMAIN}:${port}`),
    site: new URL(site),
    projects: new URL(site),
  });
  serve = security.app.getHttpAdapter().getInstance() as typeof serve;
  const database = security.app.get(DataSource);

  const address = payload('account', 254);
  const login = payload('login', 64);
  const owner = await security.createSite({ login, email: address });
  const other = await security.createSite();
  const admin = await security.createAccount({ admin: true });
  security.app.get(ConfigService).set('EXAMPLE_PORTFOLIO', owner.username);
  await writeProfile();
  await writePath();
  await writeProjects();
  await writeReports();
  await writeFeedback();
  await writeCvImport();
  await writeCvSettings();

  async function shutDown(): Promise<void> {
    await closeBrowsers();
    await security?.close();
    await close(server);
    rmSync(folder, { recursive: true, force: true });
  }

  return {
    security,
    database,
    owner,
    other,
    admin,
    site,
    email,
    expected,
    write,
    visitsOf,
    open,
    explore,
    expectNothingRan,
    closeBrowsers,
    close: shutDown,
  };
}
