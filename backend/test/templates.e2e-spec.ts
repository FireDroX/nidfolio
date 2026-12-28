import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { Link } from '../src/portfolios/entities/link.entity.js';
import { PathStep } from '../src/portfolios/entities/path-step.entity.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Skill } from '../src/portfolios/entities/skill.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { parseDocument } from './support/parse-document.js';
import {
  DEMOS,
  type DemoContent,
  openDemoContent,
} from './support/seed-demos.js';

const HOSTILE = `"><script>alert(1)</script>`;
const ESCAPED = '&lt;script&gt;alert(1)&lt;/script&gt;';
const PLATFORM_SCRIPT =
  /<script type="module" src="\/assets\/platform\/[\w-]+\.js\?v=\w+"><\/script>/g;

function expectOutline(html: string, url: string): void {
  const page = parseDocument(html, 'text/html');
  const levels = Array.from(
    page.querySelectorAll('h1, h2, h3, h4, h5, h6'),
    ({ tagName }) => Number(tagName.slice(1)),
  );
  expect(
    levels.filter((level) => level === 1),
    url,
  ).toHaveLength(1);
  levels.forEach((level, index) => {
    expect(level, `${url}: ${levels.join('')}`).toBeLessThanOrEqual(
      (levels[index - 1] ?? 0) + 1,
    );
  });
  const links = page.querySelectorAll('footer a.pl-product');
  expect(links, url).toHaveLength(1);
  expect(links[0].getAttribute('href'), url).toBe(
    'http://localhost:3000/?lang=fr',
  );
  expect(links[0].textContent, url).toBe('Portfolio créé avec Example');
}

function emptyBlocks(html: string): string[] {
  const page = parseDocument(html, 'text/html');
  return Array.from(
    page.querySelectorAll(
      'div, dl, ul, ol, nav, p, span.index-text, span.index-meta',
    ),
  )
    .filter(
      (block) =>
        !block.textContent.trim() &&
        !block.querySelector('img, iframe, input, progress, button') &&
        !block.closest('[aria-hidden="true"]'),
    )
    .map((block) => block.outerHTML);
}

describe.each(['signature', 'minimal', 'neon', 'commit', 'nuage', 'bureau'])(
  'template %s',
  (template) => {
    let app: NestExpressApplication;
    let content: DemoContent;

    async function visit(url: string): Promise<string> {
      const response = await request(app.getHttpServer())
        .get(url)
        .query({ template })
        .set('Host', 'localhost:3000');
      expect(response.status, url).toBe(200);
      return response.text;
    }

    beforeAll(async () => {
      content = await openDemoContent();
      app = await createTestApp({ origins: {} });
    });

    afterEach(() => content.seedAll());

    afterAll(async () => {
      await app.close();
      await content.close();
    });

    it('keeps all the content', async () => {
      const pages = {
        '/firedrox': [
          'Développeur web, je cherche une alternance',
          'je construis en React et Node.js',
          'Dès septembre 2027',
          'NestWiki',
          '/assets/platform/achievements.js',
          'data-pl-copyright',
        ],
        '/firedrox/about': [
          'je construis pour comprendre',
          'Bachelor Informatique',
          'Stage développeur fullstack',
          'Alternance recherchée',
          'WebStorm',
        ],
        '/firedrox/projects': ['NestWiki', 'Orbite', 'Pokeflip V2', 'Homelab'],
        '/firedrox/projects/orbite': [
          'changez d’orbite',
          'JavaScript',
          'Claude',
          'Décembre 2026',
          '<iframe',
        ],
        '/firedrox/projects/nestwiki': ['https://github.com/FireDroX/nestwiki'],
        '/firedrox/contact': [
          'mailto:contact@addrien.fr',
          'linkedin.com/in/adrien-pourlier',
          'https://ko-fi.com/addrien',
        ],
        '/demo/about': ['Léa Moreau', '/assets/portfolios/demo/avatar'],
      };
      for (const [url, texts] of Object.entries(pages)) {
        const html = await visit(url);
        for (const text of texts) {
          expect(html, url).toContain(text);
        }
      }
    });

    it('orders the headings and links to the product on every page', async () => {
      for (const { profile, projects } of DEMOS) {
        const base = `/${profile.username}`;
        for (const url of [
          base,
          `${base}/about`,
          `${base}/projects`,
          ...projects.map(({ slug }) => `${base}/projects/${slug}`),
          `${base}/contact`,
          ...(profile.username === 'firedrox' ? [`${base}/achievements`] : []),
        ]) {
          expectOutline(await visit(url), url);
        }
      }
    });

    it('preloads the latin files of its fonts', async () => {
      const files = {
        signature: ['urbanist-latin-wght'],
        commit: ['dm-mono-latin-400', 'inter-latin-wght'],
        nuage: ['figtree-latin-wght'],
        bureau: ['familjen-grotesk-latin-wght'],
      }[template] ?? ['inter-latin-wght'];
      const hrefs = files.map(
        (file) => `/assets/platform/fonts/${file}-normal.woff2`,
      );
      const page = parseDocument(await visit('/demo'), 'text/html');
      const preloads = Array.from(
        page.querySelectorAll('link[rel="preload"]'),
        (link) => ({
          href: link.getAttribute('href'),
          as: link.getAttribute('as'),
          type: link.getAttribute('type'),
          crossorigin: link.hasAttribute('crossorigin'),
        }),
      );
      expect(preloads).toEqual(
        hrefs.map((href) => ({
          href,
          as: 'font',
          type: 'font/woff2',
          crossorigin: true,
        })),
      );
      for (const href of hrefs) {
        const response = await request(app.getHttpServer())
          .get(href)
          .set('Host', 'localhost:3000');
        expect(response.status, href).toBe(200);
      }
    });

    it('renders the achievements page in its layout', async () => {
      const html = await visit('/firedrox/achievements');
      const header =
        {
          signature: 'nav nav--centre',
          neon: 'class="bar-name"',
          commit: 'class="user"',
          bureau: 'class="menubar-name"',
        }[template] ?? 'class="top-name"';
      for (const text of [
        header,
        {
          signature: 'class="hero achievements-hero"',
          neon: 'class="hero achievements vault"',
          commit: 'class="achievements"',
          nuage: 'class="intro wrap centre achievements"',
          bureau: 'class="win achievements"',
        }[template] ?? 'class="pl-achievements-page"',
        'data-pl-copyright',
        'data-pl-progress',
        'data-pl-achievement="konami-code"',
        'Le premier code de triche de l’histoire.',
        '/assets/platform/achievements.css',
        '/assets/platform/achievements-page.js',
      ]) {
        expect(html).toContain(text);
      }
      expect(html).toMatch(/href="\/firedrox\/achievements\?lang=en/);
    });

    it('displays hostile content as text', async () => {
      const { manager } = content.database;
      const text = { fr: HOSTILE };
      await manager.update(
        Portfolio,
        { username: 'demo' },
        {
          displayName: HOSTILE,
          headline: text,
          bio: text,
          about: text,
          location: HOSTILE,
          contactEmail: HOSTILE,
          config: { version: 1, achievements: true },
        },
      );
      const { id } = await manager.findOneByOrFail(Portfolio, {
        username: 'demo',
      });
      await manager.update(
        PathStep,
        { portfolioId: id },
        { title: text, place: HOSTILE, description: text, stack: [HOSTILE] },
      );
      await manager.update(Link, { portfolioId: id }, { label: HOSTILE });
      await manager.delete(Skill, { portfolioId: id });
      await manager.insert(Skill, {
        portfolioId: id,
        category: HOSTILE,
        name: HOSTILE,
        position: 0,
      });
      await manager.update(
        Project,
        { slug: 'paires' },
        {
          name: HOSTILE,
          description: text,
          stack: [HOSTILE],
          contributors: [HOSTILE],
        },
      );
      for (const page of [
        '',
        '/about',
        '/projects',
        '/projects/paires',
        '/contact',
        '/achievements',
      ]) {
        const html = await visit(`/demo${page}`);
        expect(html).toContain(ESCAPED);
        expect(html.replace(PLATFORM_SCRIPT, '')).not.toContain('<script');
      }
    });

    it('renders a portfolio with nothing but a name and a headline', async () => {
      const { manager } = content.database;
      const { id } = await manager.findOneByOrFail(Portfolio, {
        username: 'demo',
      });
      await manager.update(Portfolio, id, {
        bio: null,
        about: null,
        location: null,
        contactEmail: null,
        avatarKey: null,
        lookingFor: null,
        availableFrom: null,
        durationMonths: null,
        config: { version: 1, achievements: true },
      });
      for (const entity of [Link, PathStep, Skill, Project]) {
        await manager.delete(entity, { portfolioId: id });
      }
      for (const page of [
        '',
        '/about',
        '/projects',
        '/contact',
        '/achievements',
      ]) {
        const html = await visit(`/demo${page}`);
        expect(html).toContain('Léa Moreau');
        expect(html).not.toMatch(/href=""|src=""|mailto:"/);
        expect(emptyBlocks(html), page).toEqual([]);
        expectOutline(html, page);
      }
      expect(await visit('/demo/contact')).toContain(
        'Aucun moyen de contact n’a encore été ajouté.',
      );
    });

    it('leaves no empty block when a link is the only way to reach the student', async () => {
      const { manager } = content.database;
      await manager.update(
        Portfolio,
        { username: 'demo' },
        {
          contactEmail: null,
          location: null,
          lookingFor: null,
          availableFrom: null,
          durationMonths: null,
        },
      );
      const html = await visit('/demo/contact');
      expect(emptyBlocks(html)).toEqual([]);
      expect(html).toContain('https://example.com/lea-moreau/github');
    });

    it('leaves no empty block for a project with only what is required', async () => {
      const { manager } = content.database;
      const { id: portfolioId } = await manager.findOneByOrFail(Portfolio, {
        username: 'demo',
      });
      await manager.update(
        Project,
        { portfolioId },
        {
          source: 'static',
          description: {},
          type: null,
          stack: [],
          contributors: [],
          imageKey: null,
          repoUrl: null,
          demoUrl: null,
          bundleKey: 'bundle',
        },
      );
      for (const page of ['', '/projects', '/projects/paires']) {
        expect(emptyBlocks(await visit(`/demo${page}`)), page).toEqual([]);
      }
    });

    it('shows the links of a project wherever it has some', async () => {
      const { manager } = content.database;
      const demoUrl = 'https://example.org/demo';
      const repoUrl = 'https://github.com/example/paires';
      for (const links of [
        { source: 'link', bundleKey: null, demoUrl, repoUrl: null },
        { source: 'static', bundleKey: 'bundle', demoUrl, repoUrl: null },
        { source: 'static', bundleKey: 'bundle', demoUrl: null, repoUrl },
      ] as const) {
        await manager.update(Project, { slug: 'paires' }, links);
        const html = await visit('/demo/projects/paires');
        expect(emptyBlocks(html)).toEqual([]);
        expect(html).toContain(`href="${links.demoUrl ?? links.repoUrl}"`);
      }
    });

    it('renders without the optional pages', async () => {
      await content.database.manager.update(
        Portfolio,
        { username: 'demo' },
        {
          config: {
            version: 1,
            pages: { about: false, projects: false, contact: false },
          },
        },
      );
      const html = await visit('/demo');
      expect(html).not.toMatch(
        /href="(?:"|\/demo\/(?:about|projects|contact))/,
      );
      expect(emptyBlocks(html)).toEqual([]);
    });
  },
);
