import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  type CvPdfContent,
  type CvStructureNode,
  cvRequest,
  readCvPdf,
} from '../../test/support/cv.js';
import { TEMPLATES_ROOT } from '../common/paths.js';
import { FIREDROX_PORTFOLIO } from '../database/demo/firedrox.portfolio.js';
import { STUDENT_PORTFOLIO } from '../database/demo/student.portfolio.js';
import type { Origins } from '../origins/origins.interface.js';
import type { Link } from '../portfolios/entities/link.entity.js';
import type { PathStep } from '../portfolios/entities/path-step.entity.js';
import type { Locale } from '../portfolios/entities/localized-text.js';
import type {
  CvTheme,
  PortfolioConfig,
} from '../rendering/theme/theme.interface.js';
import { applyConfig } from '../rendering/theme/theme.js';
import { parseCvTheme } from '../rendering/theme/theme.validator.js';
import { TemplateRegistryService } from '../templates/services/template-registry.service.js';
import { contrastRatio, PAPER } from './cv-colors.js';
import type { CvOmissions } from './cv-document.interface.js';
import { type CvStyle, DEFAULT_CV_STYLE, toCvStyle } from './cv-style.js';
import { CV_MESSAGES } from './messages/messages.js';
import {
  CvGeneratorService,
  type CvRequest,
} from './services/cv-generator.service.js';

const TEMPLATES = readdirSync(TEMPLATES_ROOT).filter((slug) =>
  existsSync(path.join(TEMPLATES_ROOT, slug, 'theme.json')),
);
const cvFile = (slug: string) => path.join(TEMPLATES_ROOT, slug, 'cv.json');
const ORIGINS = {
  site: new URL('https://portfolios.example'),
  isProduction: false,
} as Origins;
const LOCALES: Locale[] = ['fr', 'en'];
const FOREIGN = 'Łukasz Đorđe ŋ Việt Nam ʼ';
const LONG_PROFILE =
  'linkedin.com/in/camille-durand-de-la-fontaine-developpeuse-web-full-stack-alternance-lyon-123456789';

function address(length: number, letter = 'a'): string {
  const start = 'https://example.com/';
  return `${start}${letter.repeat(length - start.length)}`;
}

function longAddressRequest(locale: Locale): CvRequest {
  const request = cvRequest(STUDENT_PORTFOLIO, locale);
  request.content.links = [
    { kind: 'linkedin', url: `https://www.${LONG_PROFILE}/` } as Link,
  ];
  const [playable, linked, repository] = request.projects;
  playable.demoUrl = address(500);
  linked.demoUrl = address(110);
  linked.description = {
    fr: `Voir ${[60, 70, 80, 90, 100, 120].map((length) => address(length)).join(' puis ')} en ligne.`,
  };
  repository.demoUrl = null;
  repository.repoUrl = address(110, 'm');
  return request;
}

function foreignRequest(locale: Locale): CvRequest {
  const request = cvRequest(STUDENT_PORTFOLIO, locale);
  request.portfolio.displayName = FOREIGN;
  request.portfolio.headline = { fr: `Développeur ${FOREIGN}` };
  request.portfolio.bio = { fr: `Profil de ${FOREIGN}. `.repeat(6) };
  request.content.pathSteps = request.content.pathSteps.map((step) => ({
    ...step,
    title: { fr: FOREIGN },
    place: FOREIGN,
    description: { fr: `${FOREIGN} `.repeat(8) },
  }));
  return request;
}

function longRequest(locale: Locale): CvRequest {
  const request = cvRequest(STUDENT_PORTFOLIO, locale);
  const description = 'une phrase ordinaire avec des mots '.repeat(20).trim();
  request.content.pathSteps = Array.from(
    { length: 24 },
    (_, position) =>
      ({
        kind: 'experience',
        title: { fr: `Stage ${position}` },
        place: 'Lyon',
        startedOn: null,
        endedOn: null,
        description: { fr: description },
        stack: [],
        position,
      }) as unknown as PathStep,
  );
  return request;
}

const REQUESTS: Record<string, (locale: Locale) => CvRequest> = {
  'the demo student': (locale) => cvRequest(STUDENT_PORTFOLIO, locale),
  firedrox: (locale) => cvRequest(FIREDROX_PORTFOLIO, locale),
  'names from other languages': foreignRequest,
  'addresses longer than a line': longAddressRequest,
  'more than two pages': longRequest,
};

interface Written {
  content: CvPdfContent;
  pages: number;
  omissions: CvOmissions;
  file: string;
}

function onTemplate(request: CvRequest, slug: string): CvRequest {
  request.portfolio.template = { slug } as CvRequest['portfolio']['template'];
  return request;
}

function headingsOf(locale: Locale, content: CvPdfContent): string[] {
  const headings = Object.values(CV_MESSAGES[locale].headings);
  return content.pages
    .flatMap((page) => page.lines)
    .filter((line) => headings.includes(line));
}

function annotatedLinks(node: CvStructureNode): number {
  const own =
    node.role === 'Link'
      ? (node.children ?? []).filter(({ type }) => type === 'annotation').length
      : 0;
  return (node.children ?? []).reduce(
    (total, child) => total + annotatedLinks(child),
    own,
  );
}

function paintsOf(content: CvPdfContent, glyphs: string) {
  return content.pages
    .flatMap((page) => page.paints)
    .filter((paint) => paint.kind === 'text' && paint.glyphs === glyphs);
}

function fontNames(file: string): string[] {
  return [...file.matchAll(/\/FontName \/\w+\+(\S+)/g)]
    .map(([, name]) => name)
    .sort();
}

describe('CV of each template', () => {
  const registry = new TemplateRegistryService(ORIGINS, TEMPLATES_ROOT);
  const generator = new CvGeneratorService(ORIGINS, registry);
  const defaults = new Map<string, Written>();

  const styleOf = (slug: string, config: PortfolioConfig = { version: 1 }) =>
    toCvStyle(
      applyConfig(registry.getTheme(slug), config),
      registry.getCvTheme(slug),
    );

  const write = async (
    request: CvRequest,
    style?: CvStyle,
    service = generator,
  ): Promise<Written> => {
    const { pdf, pages, omissions } = await service.generate(request, style);
    return {
      content: await readCvPdf(pdf),
      pages,
      omissions,
      file: pdf.toString('latin1'),
    };
  };

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-01T12:00:00Z'));
    for (const [name, request] of Object.entries(REQUESTS)) {
      for (const locale of LOCALES) {
        defaults.set(
          `${name} ${locale}`,
          await write(request(locale), DEFAULT_CV_STYLE),
        );
      }
    }
  }, 60_000);

  afterAll(() => {
    vi.useRealTimers();
  });

  it('is compared on portfolios that are whole, foreign and too long', () => {
    const { text } = defaults.get('addresses longer than a line fr')!.content;
    expect(text).not.toContain(LONG_PROFILE);
    expect(text.replaceAll(' ', '')).toContain(LONG_PROFILE);
    expect(defaults.get('more than two pages fr')!.pages).toBe(2);
    expect(
      defaults.get('more than two pages fr')!.omissions.experiences,
    ).toBeGreaterThan(0);
    expect(defaults.get('names from other languages fr')!.content.text).toMatch(
      'Łukasz Đorđe ŋ Việt Nam ’',
    );
  });

  describe.each(TEMPLATES)('%s', (slug) => {
    it('has a valid cv.json, or none', () => {
      const file = cvFile(slug);
      const value: unknown = existsSync(file)
        ? JSON.parse(readFileSync(file, 'utf8'))
        : registry.getCvTheme(slug);
      expect(() => parseCvTheme(slug, value)).not.toThrow();
    });

    it.each(Object.keys(REQUESTS))(
      'writes the same text as the default style, for %s',
      async (name) => {
        for (const locale of LOCALES) {
          const expected = defaults.get(`${name} ${locale}`)!;
          const written = await write(onTemplate(REQUESTS[name](locale), slug));
          const { content } = written;

          expect(content.text).toBe(expected.content.text);
          expect(written.omissions).toEqual(expected.omissions);
          expect(written.pages).toBeLessThanOrEqual(2);
          expect(headingsOf(locale, content)).toEqual(
            headingsOf(locale, expected.content),
          );
          expect(content.pages.flatMap((page) => page.links)).toEqual(
            expected.content.pages.flatMap((page) => page.links),
          );
          for (const page of content.pages) {
            expect(annotatedLinks(page.structure)).toBe(page.links.length);
            expect(page.textModes).toEqual([]);
            for (const { x, y, width, text } of page.items) {
              if (text.trim()) {
                expect(x).toBeGreaterThanOrEqual(DEFAULT_CV_STYLE.margin - 0.5);
                expect(x + width).toBeLessThanOrEqual(
                  page.width - DEFAULT_CV_STYLE.margin + 0.5,
                );
                expect(y).toBeGreaterThan(0);
                expect(y).toBeLessThan(page.height);
              }
            }
            for (const { kind, tags, color, bounds } of page.paints) {
              expect(kind).not.toBe('image');
              expect(tags).toHaveLength(1);
              expect(tags[0] === 'Artifact').toBe(kind === 'path');
              if (kind === 'text') {
                expect(contrastRatio(color, PAPER)).toBeGreaterThanOrEqual(4.5);
              } else {
                const [left, top, right, bottom] = bounds;
                expect(Math.min(left, top)).toBeGreaterThan(0);
                expect(right).toBeLessThan(page.width);
                expect(bottom).toBeLessThan(page.height);
              }
            }
          }
        }
      },
      60_000,
    );

    it('keeps its headings readable on their background', () => {
      const { headings, colors } = styleOf(slug);
      const background = headings === 'tinted' ? colors.tint : PAPER;
      expect(
        contrastRatio(colors.text.heading, background),
      ).toBeGreaterThanOrEqual(4.5);
    });
  });

  it('gives every cv.json a style of its own', () => {
    const styled = TEMPLATES.filter((slug) => existsSync(cvFile(slug)));
    const styles = styled.map((slug) => {
      const { name, headings, rules, density, accent } =
        registry.getCvTheme(slug);
      return JSON.stringify([name, headings, rules, density, accent]);
    });
    expect(new Set(styles).size).toBe(styled.length);
  });

  it.each<[keyof CvTheme, string]>([
    ['headings', 'plain'],
    ['headings', 'spaced'],
    ['headings', 'bar'],
    ['headings', 'tinted'],
    ['headings', 'boxed'],
    ['headings', 'underlined'],
    ['rules', 'none'],
    ['rules', 'thin'],
    ['rules', 'thick'],
    ['rules', 'dashed'],
  ])('extracts whole headings with %s %s', async (key, value) => {
    const expected = defaults.get('the demo student fr')!;
    const { content } = await write(cvRequest(STUDENT_PORTFOLIO), {
      ...DEFAULT_CV_STYLE,
      [key]: value,
    });
    expect(content.text).toBe(expected.content.text);
    expect(headingsOf('fr', content)).toEqual([
      'Profil',
      'Expérience professionnelle',
      'Formation',
      'Projets',
      'Compétences',
    ]);
  });

  it('centres each line of the header, and only them', async () => {
    const { content } = await write(cvRequest(STUDENT_PORTFOLIO), {
      ...DEFAULT_CV_STYLE,
      name: 'center',
    });
    const [page] = content.pages;
    const items = page.items.filter(({ text }) => text.trim());
    const heading = items.find(({ text }) => text.startsWith('Profil'))!;
    const header = new Map<number, { left: number; right: number }>();
    for (const { x, y, width } of items.filter((item) => item.y > heading.y)) {
      const line = header.get(y) ?? { left: x, right: x + width };
      header.set(y, {
        left: Math.min(line.left, x),
        right: Math.max(line.right, x + width),
      });
    }
    expect(header.size).toBe(7);
    for (const { left, right } of header.values()) {
      expect(left + right).toBeCloseTo(page.width, 0);
    }
    expect(heading.x).toBe(DEFAULT_CV_STYLE.margin);
  });

  it('follows the settings of the student before those of the template', async () => {
    const request = onTemplate(cvRequest(STUDENT_PORTFOLIO), 'neon');
    request.portfolio.config = {
      version: 1,
      colors: { light: { accent: '#005500' } },
      fonts: { display: 'dm-mono' },
    };
    const { content, file } = await write(request);
    expect(paintsOf(content, 'Profil')[0].color).toBe('#005500');
    expect(fontNames(file)).toEqual([
      'DMMono-Regular',
      'Inter-Bold',
      'Inter-Regular',
    ]);
  });

  it('prints the light palette on white, whatever the mode', async () => {
    const request = onTemplate(cvRequest(STUDENT_PORTFOLIO), 'neon');
    request.portfolio.config = { version: 1, mode: 'dark' };
    const { content } = await write(request);
    const { colors } = registry.getTheme('neon');
    expect(paintsOf(content, 'Profil')[0].color).toBe(colors.light.accent);
    expect(paintsOf(content, 'Lyon')).toEqual([]);
    expect(paintsOf(content, 'BUT Informatique')[0].color).toBe(
      colors.light.ink,
    );
  });

  it('replaces the colours that cannot be read on white', async () => {
    const request = onTemplate(cvRequest(STUDENT_PORTFOLIO), 'neon');
    request.portfolio.config = {
      version: 1,
      colors: { light: { accent: '#fcee0a', ink: '#ffffff' } },
    };
    const { content } = await write(request);
    const [heading] = paintsOf(content, 'Profil');
    expect(heading.color).not.toBe('#fcee0a');
    expect(contrastRatio(heading.color, PAPER)).toBeGreaterThanOrEqual(4.5);
    expect(paintsOf(content, 'BUT Informatique')[0].color).toBe('#1a1a1a');
  });

  it('lets a given style win over the template', async () => {
    const request = onTemplate(cvRequest(STUDENT_PORTFOLIO), 'commit');
    const { file } = await write(request, DEFAULT_CV_STYLE);
    expect(fontNames(file)).toEqual(['Inter-Bold', 'Inter-Regular']);
  });

  it.each(Object.keys(REQUESTS))(
    'keeps the same text on two pages in a wide font, for %s',
    async (name) => {
      const root = mkdtempSync(path.join(tmpdir(), 'cv-templates-'));
      try {
        mkdirSync(path.join(root, 'mono'));
        writeFileSync(
          path.join(root, 'mono', 'theme.json'),
          JSON.stringify({
            ...registry.getTheme('minimal'),
            fonts: { display: 'dm-mono', text: 'dm-mono' },
          }),
        );
        writeFileSync(
          path.join(root, 'mono', 'cv.json'),
          JSON.stringify({
            ...registry.getCvTheme('minimal'),
            headings: 'spaced',
          }),
        );
        const mono = new CvGeneratorService(
          ORIGINS,
          new TemplateRegistryService(ORIGINS, root),
        );
        const expected = defaults.get(`${name} fr`)!;
        const written = await write(
          onTemplate(REQUESTS[name]('fr'), 'mono'),
          undefined,
          mono,
        );
        expect(written.content.text).toBe(expected.content.text);
        expect(written.omissions).toEqual(expected.omissions);
        expect(written.pages).toBeLessThanOrEqual(2);
        expect(written.content.pages).toHaveLength(written.pages);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
    30_000,
  );
});
