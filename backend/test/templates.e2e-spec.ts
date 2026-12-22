import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { Link } from '../src/portfolios/entities/link.entity.js';
import { PathStep } from '../src/portfolios/entities/path-step.entity.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Skill } from '../src/portfolios/entities/skill.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { type DemoContent, openDemoContent } from './support/seed-demos.js';

const HOSTILE = `"><script>alert(1)</script>`;
const ESCAPED = '&lt;script&gt;alert(1)&lt;/script&gt;';
const PLATFORM_SCRIPT =
  /<script type="module" src="\/assets\/platform\/[\w-]+\.js\?v=\w+"><\/script>/g;

describe.each(['signature', 'minimal'])('template %s', (template) => {
  let app: NestExpressApplication;
  let content: DemoContent;

  async function visit(url: string): Promise<string> {
    const response = await request(app.getHttpServer())
      .get(url)
      .query({ template })
      .set('Host', 'site.localhost:3000');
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

  it('renders the achievements page in its layout', async () => {
    const html = await visit('/firedrox/achievements');
    for (const text of [
      template === 'signature' ? 'nav nav--centre' : 'class="top-name"',
      template === 'signature'
        ? 'class="hero achievements-hero"'
        : 'class="pl-achievements-page"',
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
    expect(await visit('/demo')).not.toMatch(
      /href="(?:"|\/demo\/(?:about|projects|contact))/,
    );
  });
});
