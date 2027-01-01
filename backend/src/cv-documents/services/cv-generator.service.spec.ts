import type { WorkerOptions } from 'node:worker_threads';
import {
  collapse,
  type CvStructureNode,
  cvRequest,
  readCvPdf,
} from '../../../test/support/cv.js';
import { CvGenerationBusyException } from '../../common/exceptions/cv-documents/cv-generation-busy.exception.js';
import { FIREDROX_PORTFOLIO } from '../../database/demo/firedrox.portfolio.js';
import { STUDENT_PORTFOLIO } from '../../database/demo/student.portfolio.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { Link } from '../../portfolios/entities/link.entity.js';
import type { PathStep } from '../../portfolios/entities/path-step.entity.js';
import type { Skill } from '../../portfolios/entities/skill.entity.js';
import {
  PATH_STEPS_MAX_COUNT,
  SKILL_CATEGORY_MAX_LENGTH,
  SKILL_NAME_MAX_LENGTH,
  SKILLS_MAX_COUNT,
  STEP_DESCRIPTION_MAX_LENGTH,
  STEP_PLACE_MAX_LENGTH,
  STEP_TITLE_MAX_LENGTH,
  TECHNOLOGIES_MAX_COUNT,
  TECHNOLOGY_MAX_LENGTH,
} from '../../portfolios/path.constants.js';
import {
  BIO_MAX_LENGTH,
  CONTACT_EMAIL_MAX_LENGTH,
  DISPLAY_NAME_MAX_LENGTH,
  HEADLINE_MAX_LENGTH,
  LINK_URL_MAX_LENGTH,
  LINKS_MAX_COUNT,
  LOCATION_MAX_LENGTH,
} from '../../portfolios/profile.constants.js';
import {
  DESCRIPTION_LENGTH,
  NAME_LENGTH,
} from '../../projects/dto/create-project.dto.js';
import type { Project } from '../../projects/entities/project.entity.js';
import { URL_LENGTH } from '../../projects/web-address.js';
import type {
  Theme,
  ThemeFont,
} from '../../rendering/theme/theme.interface.js';
import { DEFAULT_CV_THEME } from '../../rendering/theme/theme.js';
import type { TemplateRegistryService } from '../../templates/services/template-registry.service.js';
import {
  CV_GENERATION_TIMEOUT_MS,
  MAX_CV_WORKER_HEAP_MB,
  MAX_WAITING_CV_GENERATIONS,
} from '../cv-documents.constants.js';
import { DEFAULT_CV_STYLE } from '../cv-style.js';
import { CvGeneratorService, type CvRequest } from './cv-generator.service.js';

const threads = vi.hoisted((): WorkerOptions[] => []);

vi.mock('node:worker_threads', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:worker_threads')>();
  return {
    ...original,
    Worker: class extends original.Worker {
      constructor(file: URL, options: WorkerOptions) {
        threads.push(options);
        super(file, options);
      }
    },
  };
});

const ORIGINS = { site: new URL('https://portfolios.example') } as Origins;
const PALETTE = {
  bg: '#ffffff',
  surface: '#ffffff',
  ink: '#1a1a1a',
  muted: '#555555',
  accent: '#1a1a1a',
};
const THEME: Theme = {
  name: 'Plain',
  mode: 'light',
  colors: { dark: PALETTE, light: PALETTE },
  fonts: { display: 'inter', text: 'inter' },
};
const TEMPLATES = {
  getTheme: () => THEME,
  getCvTheme: () => DEFAULT_CV_THEME,
} as unknown as TemplateRegistryService;
const NOTHING_LEFT_OUT = {
  shortenedDescriptions: 0,
  experiences: 0,
  educations: 0,
  projects: 0,
  skillCategories: 0,
  skills: 0,
  characters: [],
};

const STUDENT_TEXT = `
Léa Moreau
Étudiante en BUT Informatique, développeuse web
lea.moreau@example.com | Lyon
LinkedIn : example.com/lea-moreau/linkedin
GitHub : example.com/lea-moreau/github
Portfolio : portfolios.example/demo
Recherche un stage de 3 mois à partir d’avril 2027
Profil
En deuxième année à Lyon, je crée des outils simples pour la vie étudiante. Je cherche un stage de dix semaines au printemps.
Expérience professionnelle
Bénévole, site du ciné-club
Association Pellicule, Lyon | 11/2025 – 06/2026
Refonte du programme en ligne et des réservations, avec une formation des bénévoles à la mise à jour.
Technologies : Vue, Django, PostgreSQL
Formation
BUT Informatique
IUT de Lyon | 09/2025 – Aujourd'hui
Développement web, bases de données, réseaux et gestion de projet.
Projets
Paires
Un jeu de mémoire avec des symboles de code. Huit paires à retrouver en un minimum de coups, au clavier comme à la souris.
Le record reste enregistré dans le navigateur.
Technologies : HTML, CSS, JavaScript
portfolios.example/demo/projects/paires
Pellicule
Le programme et les réservations d’un ciné-club de quartier. Les bénévoles ajoutent une séance en moins d’une minute.
Technologies : Vue, Django, PostgreSQL
example.com/pellicule
Covoit’ Campus
Une application de covoiturage entre étudiants, réalisée à quatre en projet de semestre.
Technologies : JavaScript, Python
example.com/covoit-campus
agenda-iut
Un script qui transforme l’emploi du temps de l’IUT en calendrier à importer dans son téléphone.
Technologies : Python
example.com/agenda-iut
Compétences
Langages : HTML, CSS, JavaScript, Python
Frameworks : Vue, Django
Outils : Git, PostgreSQL, Figma
`;

const FIREDROX_FRENCH_TEXT = `
Adrien
Développeur web, je cherche une alternance
contact@addrien.fr | Paris
LinkedIn : linkedin.com/in/adrien-pourlier
GitHub : github.com/FireDroX
Portfolio : portfolios.example/firedrox
Recherche une alternance à partir de septembre 2027
Profil
Étudiant à l’ESGI Paris, je construis en React et Node.js. Mes projets tournent en ligne : essayez-les.
Expérience professionnelle
Stage développeur fullstack
CHASSOCIES · Ctrl-Alt-Debt, Paris | 08/2026 – 08/2026
Une application web de comptabilité qui garde chaque justificatif au bon endroit : gestion et stockage des pièces (MinIO / S3), et un schéma de base de données qui évolue par migrations versionnées sans casser les données (PostgreSQL / TypeORM). Travail en équipe avec Jira et un workflow Git/GitHub.
Technologies : NestJS, React, TypeScript, shadcn/ui
Formation
Bachelor Informatique
ESGI Paris 12e | 09/2025 – Aujourd'hui
Programmation en C, développement web en HTML/CSS et PHP, algorithmique.
Projets
NestWiki - Wiki collaboratif
Clone de WikiJS développé de zéro (NestJS/TypeORM/MySQL + React) : pages versionnées, permissions par rôle, recherche full-text et connecteur MCP en OAuth 2.0.
Technologies : React, TypeScript, NestJS
wiki.addrien.fr
Orbite
Un jeu d’adresse à un seul bouton, écrit en JavaScript sans bibliothèque : changez d’orbite pour attraper les éclats et éviter les débris. Le meilleur score reste enregistré dans le navigateur.
Technologies : JavaScript, HTML, CSS
portfolios.example/firedrox/projects/orbite
Pokeflip V2
Refonte complète de PokeFlip : migration vers Vite et MySQL, nouvelle DA responsive, multijoueur Socket.IO fiabilisé, profils enrichis avec succès et couleurs animées, mentions légales revues et déploiement Docker corrigé.
Technologies : React, Express, Socket.io
addrien.fr/projects/pokeflip_v2
Homelab
Le schéma interactif de mon homelab Proxmox : suis une requête vers addrien.fr, wiki.addrien.fr ou url.addrien.fr, de Cloudflare au conteneur, par un tunnel sortant chiffré. Aucun port ouvert à la maison : essaie l’accès direct.
Technologies : Cloudflare, Docker, Proxmox
addrien.fr/projects/homelab
Compétences
Frontend : React, JavaScript, TypeScript, HTML, CSS, Tailwind
Backend : Node, Express, Nest, PHP, MySQL, PostgreSQL
Outils : VS Code, Docker, Git, GitHub, Cloudflare, WebStorm
`;

const FIREDROX_ENGLISH_TEXT = `
Adrien
Web developer looking for a work-study placement
contact@addrien.fr | Paris
LinkedIn: linkedin.com/in/adrien-pourlier
GitHub: github.com/FireDroX
Portfolio: portfolios.example/firedrox?lang=en
Looking for a work-study placement from September 2027
Profile
I study at ESGI Paris and build with React and Node.js. My projects run online: try them.
Work experience
Full-stack developer internship
CHASSOCIES · Ctrl-Alt-Debt, Paris | 08/2026 – 08/2026
A web accounting app that keeps every receipt in the right place: managing and storing documents (MinIO / S3), and a database schema that evolves through versioned migrations without breaking data (PostgreSQL / TypeORM). Teamwork with Jira and a Git/GitHub workflow.
Technologies: NestJS, React, TypeScript, shadcn/ui
Education
Bachelor in Computer Science
ESGI Paris 12e | 09/2025 – Present
C programming, web development with HTML/CSS and PHP, algorithms.
Projects
NestWiki - Wiki collaboratif
A WikiJS-inspired wiki built from scratch (NestJS/TypeORM/MySQL + React): append-only page versioning, role-based permissions, full-text search and an OAuth 2.0 MCP connector.
Technologies: React, TypeScript, NestJS
wiki.addrien.fr
Orbite
A one-button skill game written in JavaScript without any library: switch orbits to catch the sparks and avoid the debris. The best score is kept in the browser.
Technologies: JavaScript, HTML, CSS
portfolios.example/firedrox/projects/orbite?lang=en
Pokeflip V2
Complete rebuild of PokeFlip: migration to Vite and MySQL, new responsive design, reliable Socket.IO multiplayer, enhanced profiles with achievements and animated colors, updated legal pages and improved Docker deployment.
Technologies: React, Express, Socket.io
addrien.fr/projects/pokeflip_v2
Homelab
An interactive map of my Proxmox homelab: follow a request to addrien.fr, wiki.addrien.fr or url.addrien.fr from Cloudflare down to its container, through an encrypted outbound tunnel. No port is open at home: try the direct route.
Technologies: Cloudflare, Docker, Proxmox
addrien.fr/projects/homelab
Skills
Frontend: React, JavaScript, TypeScript, HTML, CSS, Tailwind
Backend: Node, Express, Nest, PHP, MySQL, PostgreSQL
Outils: VS Code, Docker, Git, GitHub, Cloudflare, WebStorm
`;

const SAMPLE =
  'Éàçùîô œuvre C++ C# Node.js 2020–2027 l’été 15 € jean-luc@ex-mail.fr fi ffi 10x20 ->';

function bare(overrides: {
  displayName?: string;
  headline?: string;
  bio?: string;
  steps?: Partial<PathStep>[];
}): CvRequest {
  return {
    portfolio: {
      username: 'camille',
      status: 'draft',
      displayName: overrides.displayName ?? 'Camille Durand',
      headline: { fr: overrides.headline ?? 'Développeuse web' },
      bio: overrides.bio ? { fr: overrides.bio } : null,
      contactEmail: null,
      location: null,
      defaultLocale: 'fr',
      lookingFor: null,
      availableFrom: null,
      durationMonths: null,
      template: { slug: 'plain' },
      config: { version: 1 },
    } as unknown as CvRequest['portfolio'],
    content: {
      links: [],
      pathSteps: (overrides.steps ?? []).map(
        (step, position) =>
          ({
            kind: 'experience',
            title: { fr: 'Stage' },
            place: '',
            startedOn: null,
            endedOn: null,
            description: null,
            stack: [],
            position,
            ...step,
          }) as PathStep,
      ),
      skills: [],
    },
    projects: [],
    locale: 'fr',
    title: null,
    phone: null,
  };
}

function maximumRequest(filler: (length: number) => string): CvRequest {
  const marked = (marker: string, length: number) =>
    `${marker} ${filler(length)}`.slice(0, length);
  const count = (index: number) => String(index).padStart(3, '0');
  const stack = Array.from({ length: TECHNOLOGIES_MAX_COUNT }, () =>
    filler(TECHNOLOGY_MAX_LENGTH),
  );
  const url = (host: string, length: number) =>
    `https://${host}.example/`.padEnd(length, 'a');
  const request = bare({
    displayName: filler(DISPLAY_NAME_MAX_LENGTH),
    headline: filler(HEADLINE_MAX_LENGTH),
    bio: 'a\n'.repeat(BIO_MAX_LENGTH / 2),
    steps: Array.from({ length: PATH_STEPS_MAX_COUNT }, (_, index) => ({
      kind: index % 2 ? 'education' : 'experience',
      title: {
        fr: marked(
          `${index % 2 ? 'EDU' : 'XP'}${count(index)}`,
          STEP_TITLE_MAX_LENGTH,
        ),
      },
      place: filler(STEP_PLACE_MAX_LENGTH),
      startedOn: '2020-01-01',
      endedOn: '2021-01-01',
      description: { fr: filler(STEP_DESCRIPTION_MAX_LENGTH) },
      stack,
    })),
  });
  request.portfolio.status = 'published';
  request.portfolio.location = filler(LOCATION_MAX_LENGTH);
  request.portfolio.contactEmail = `${'a'.repeat(
    CONTACT_EMAIL_MAX_LENGTH - '@exemple.fr'.length,
  )}@exemple.fr`;
  request.content.links = Array.from(
    { length: LINKS_MAX_COUNT },
    (_, position) =>
      ({
        kind: 'website',
        url: url(`site${position}`, LINK_URL_MAX_LENGTH),
        position,
      }) as Link,
  );
  request.content.skills = Array.from(
    { length: SKILLS_MAX_COUNT },
    (_, position) =>
      ({
        category: marked(`CAT${count(position)}`, SKILL_CATEGORY_MAX_LENGTH),
        name: filler(SKILL_NAME_MAX_LENGTH),
        position,
      }) as Skill,
  );
  request.projects = Array.from(
    { length: 12 },
    (_, index) =>
      ({
        name: marked(`PRJ${count(index)}`, NAME_LENGTH),
        slug: `projet-${index}`,
        published: true,
        description: { fr: filler(DESCRIPTION_LENGTH) },
        stack,
        demoUrl: url(`demo${index}`, URL_LENGTH),
        repoUrl: null,
        bundleKey: null,
      }) as unknown as Project,
  );
  return request;
}

const prose = (length: number) =>
  'une phrase ordinaire avec des mots '
    .repeat(Math.ceil(length / 35))
    .slice(0, length)
    .trim();
const oneWord = (length: number) => 'W'.repeat(length);

const UNREADABLE = '漢字 \u{1F389}';

function unreadableStep(kind: PathStep['kind']): Partial<PathStep> {
  return {
    kind,
    title: { fr: UNREADABLE },
    place: UNREADABLE,
    description: { fr: UNREADABLE },
    stack: [UNREADABLE],
  };
}

function withSkills(
  request: CvRequest,
  skills: [category: string, name: string][],
): CvRequest {
  request.content.skills = skills.map(
    ([category, name], position) => ({ category, name, position }) as Skill,
  );
  return request;
}

function withProjects(request: CvRequest, names: string[]): CvRequest {
  request.projects = names.map(
    (name) =>
      ({
        name,
        published: true,
        description: {},
        stack: [],
        demoUrl: null,
        repoUrl: null,
        bundleKey: null,
      }) as unknown as Project,
  );
  return request;
}

function roles(node: CvStructureNode): string[] {
  return [
    ...(node.role ? [node.role] : []),
    ...(node.children ?? []).flatMap(roles),
  ];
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

describe('CvGeneratorService', () => {
  const generator = new CvGeneratorService(ORIGINS, TEMPLATES);

  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-01T12:00:00Z'));
  });

  afterAll(() => {
    vi.useRealTimers();
  });

  it.each([
    ['the demo student', STUDENT_PORTFOLIO, 'fr', STUDENT_TEXT],
    ['firedrox in French', FIREDROX_PORTFOLIO, 'fr', FIREDROX_FRENCH_TEXT],
    ['firedrox in English', FIREDROX_PORTFOLIO, 'en', FIREDROX_ENGLISH_TEXT],
  ] as const)(
    'writes the whole CV of %s, in order, on one page',
    async (_, demo, locale, expected) => {
      const { pdf, pages, omissions } = await generator.generate(
        cvRequest(demo, locale),
      );
      expect((await readCvPdf(pdf)).text).toBe(collapse(expected));
      expect(pages).toBe(1);
      expect(omissions).toEqual(NOTHING_LEFT_OUT);
    },
  );

  it.each<ThemeFont>([
    'urbanist',
    'inter',
    'dm-mono',
    'figtree',
    'familjen-grotesk',
  ])('gives back the exact characters drawn in %s', async (font) => {
    const request = bare({
      displayName: 'Noël Œ fi ->',
      headline: SAMPLE,
      steps: [{ title: { fr: SAMPLE }, description: { fr: SAMPLE } }],
    });
    const { pdf, omissions } = await generator.generate(request, {
      ...DEFAULT_CV_STYLE,
      fonts: { display: font, text: font },
    });
    const { pages, text } = await readCvPdf(pdf);
    expect(text).toBe(
      `Noël Œ fi -> ${SAMPLE} Expérience professionnelle ${SAMPLE} ${SAMPLE}`,
    );
    expect(omissions.characters).toEqual([]);
    expect(pages).toHaveLength(1);
    const names = [
      ...pdf.toString('latin1').matchAll(/\/FontName \/\w+\+(\S+)/g),
    ]
      .map(([, name]) => name)
      .sort();
    const family = {
      urbanist: 'Urbanist',
      inter: 'Inter',
      'dm-mono': 'DMMono',
      figtree: 'Figtree',
      'familjen-grotesk': 'FamiljenGrotesk',
    }[font];
    expect(names).toEqual(
      font === 'dm-mono'
        ? [`${family}-Regular`]
        : [`${family}-Bold`, `${family}-Regular`],
    );
  });

  it('writes one character for each glyph, and says what it replaced', async () => {
    const { pdf, omissions } = await generator.generate(
      bare({ headline: 'porte\u2011clés, \ufb01che, l\u02bcété' }),
    );
    expect((await readCvPdf(pdf)).text).toContain('porte-clés, fiche, l’été');
    expect(omissions.characters).toEqual(['\u2011', '\ufb01', '\u02bc']);
  });

  it('tags the document and keeps everything visible in one column', async () => {
    const { pdf } = await generator.generate(cvRequest(STUDENT_PORTFOLIO));
    const content = await readCvPdf(pdf);
    const [page] = content.pages;
    expect(content).toMatchObject({
      title: 'CV – Léa Moreau',
      author: 'Léa Moreau',
      language: 'fr-FR',
      marked: true,
    });

    const used = roles(page.structure);
    expect(new Set(used)).toEqual(
      new Set(['Root', 'Document', 'Sect', 'H1', 'H2', 'H3', 'P', 'Link']),
    );
    expect(used.filter((role) => role === 'H1')).toHaveLength(1);
    expect(used.filter((role) => role === 'H2')).toHaveLength(5);
    expect(used.filter((role) => role === 'H3')).toHaveLength(6);

    expect(page.links).toEqual([
      'mailto:lea.moreau@example.com',
      'https://example.com/lea-moreau/linkedin',
      'https://example.com/lea-moreau/github',
      'https://portfolios.example/demo',
      'https://portfolios.example/demo/projects/paires',
      'https://example.com/pellicule',
      'https://example.com/covoit-campus',
      'https://example.com/agenda-iut',
    ]);
    expect(annotatedLinks(page.structure)).toBe(page.links.length);

    const paths = page.paints.filter(({ kind }) => kind === 'path');
    expect(paths).toHaveLength(5);
    expect(paths.every(({ tags }) => tags.includes('Artifact'))).toBe(true);
    const texts = page.paints.filter(({ kind }) => kind === 'text');
    expect(
      texts.every(
        ({ tags }) => tags.length === 1 && !tags.includes('Artifact'),
      ),
    ).toBe(true);
    expect(page.paints.filter(({ kind }) => kind === 'image')).toEqual([]);
    expect(page.textModes).toEqual([]);

    const starts = new Map<number, number>();
    for (const { x, y, width, text } of page.items) {
      if (text.trim()) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x + width).toBeLessThanOrEqual(page.width);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(page.height);
        starts.set(y, Math.min(x, starts.get(y) ?? x));
      }
    }
    expect(new Set(starts.values())).toEqual(
      new Set([DEFAULT_CV_STYLE.margin]),
    );

    const file = pdf.toString('latin1');
    expect(file).not.toContain('Helvetica');
    expect(file.match(/\/Subtype \/Type0/g)).toHaveLength(2);
    expect(file.match(/\/ToUnicode/g)).toHaveLength(2);
    expect(file.match(/\/FontFile2/g)).toHaveLength(2);
    expect(file).toContain('/DisplayDocTitle true');
    expect(file.startsWith('%PDF-1.7')).toBe(true);
  });

  it('links an address with accents by its ASCII form, and writes it as typed', async () => {
    const request = withProjects(bare({}), ['Chemin', 'Domaine']);
    request.projects[0].demoUrl = 'https://exemple.fr/démo';
    request.projects[1].demoUrl = 'https://démo.fr/';
    const { pdf } = await generator.generate(request);
    const content = await readCvPdf(pdf);
    expect(content.text).toContain('Chemin exemple.fr/démo Domaine démo.fr');
    expect(content.pages.flatMap((page) => page.links)).toEqual([
      'https://exemple.fr/d%C3%A9mo',
      'https://xn--dmo-bma.fr/',
    ]);
  });

  it('leaves no empty square nor error for characters the font lacks', async () => {
    const { pdf, omissions } = await generator.generate(
      bare({
        displayName: '\u{1F389}漢字',
        headline: 'Việt Nam \u{1F389} 漢字, q\u0302',
        steps: [{ title: { fr: '漢字' }, description: { fr: '\u{1F389}' } }],
      }),
    );
    const content = await readCvPdf(pdf);
    expect(content.text).toBe('camille Việt Nam, q');
    expect(content.title).toBe('CV – camille');
    expect(
      content.pages
        .flatMap((page) => page.paints)
        .some(({ glyphs }) => glyphs.includes('\u0000')),
    ).toBe(false);
    expect(omissions.characters).toEqual(
      expect.arrayContaining(['\u{1F389}', '漢', '字', 'q\u0302']),
    );
  });

  it.each([
    [
      'an experience',
      bare({
        steps: [
          unreadableStep('experience'),
          { title: { fr: UNREADABLE }, place: 'Lyon' },
        ],
      }),
      { experiences: 1 },
      'Expérience professionnelle Lyon',
    ],
    [
      'an education and its section',
      bare({ steps: [unreadableStep('education')] }),
      { educations: 1 },
      '',
    ],
    [
      'a project',
      withProjects(bare({}), [UNREADABLE, 'Paires']),
      { projects: 1 },
      'Projets Paires',
    ],
    [
      'a skill category, without counting its skills again',
      withSkills(bare({}), [
        ['Langues', UNREADABLE],
        ['Langues', UNREADABLE],
        ['Outils', 'Git'],
      ]),
      { skillCategories: 1 },
      'Compétences Outils : Git',
    ],
    [
      'a skill',
      withSkills(bare({}), [
        ['Outils', 'Git'],
        ['Outils', UNREADABLE],
      ]),
      { skills: 1 },
      'Compétences Outils : Git',
    ],
  ])(
    'counts %s made only of characters the font lacks',
    async (_, request, removed, rest) => {
      const { pdf, omissions } = await generator.generate(request);
      expect((await readCvPdf(pdf)).text).toBe(
        `Camille Durand Développeuse web ${rest}`.trim(),
      );
      expect(omissions).toEqual({
        ...NOTHING_LEFT_OUT,
        ...removed,
        characters: ['漢', '字', '\u{1F389}'],
      });
    },
  );

  it('adds what the font cannot write to what two pages cannot hold, once each', async () => {
    const steps = Array.from({ length: 60 }, (_, index) => ({
      title: { fr: `Stage ${index}` },
      description: { fr: prose(150) },
    }));
    const { pdf, pages, omissions } = await generator.generate(
      bare({
        steps: [
          ...steps,
          unreadableStep('experience'),
          unreadableStep('education'),
          { kind: 'education', title: { fr: 'BUT' } },
        ],
      }),
    );
    const { text } = await readCvPdf(pdf);
    const kept = text.match(/Stage \d+/g)!.length;
    expect(pages).toBe(2);
    expect(kept).toBeLessThan(steps.length);
    expect(text).toContain('Formation BUT');
    expect(omissions).toMatchObject({
      experiences: steps.length + 1 - kept,
      educations: 1,
    });
  });

  it('gives a valid page for an almost empty portfolio', async () => {
    const { pdf, pages, omissions } = await generator.generate(bare({}));
    const content = await readCvPdf(pdf);
    expect(content.text).toBe('Camille Durand Développeuse web');
    expect(content.pages).toHaveLength(1);
    expect(pages).toBe(1);
    expect(omissions).toEqual(NOTHING_LEFT_OUT);
  });

  it('goes to a second page for a little too much, without cutting', async () => {
    const steps = Array.from({ length: 14 }, (_, index) => ({
      title: { fr: `Stage ${index}` },
      description: { fr: prose(400) },
    }));
    const { pdf, pages, omissions } = await generator.generate(bare({ steps }));
    const content = await readCvPdf(pdf);
    expect(pages).toBe(2);
    expect(content.pages).toHaveLength(2);
    expect(content.text.match(/Stage \d+/g)).toHaveLength(14);
    expect(omissions).toEqual(NOTHING_LEFT_OUT);
  });

  it.each([
    ['ordinary words', prose],
    ['words without a space', oneWord],
  ])(
    'holds the most a portfolio accepts in %s on two pages, and says what it left out',
    async (_, filler) => {
      const request = maximumRequest(filler);
      let beats = 0;
      let done = false;
      const beat = () => {
        beats += 1;
        if (!done) {
          setImmediate(beat);
        }
      };
      setImmediate(beat);
      const { pdf, pages, omissions } = await generator.generate(request);
      done = true;
      expect(beats).toBeGreaterThan(100);

      const content = await readCvPdf(pdf);
      expect(pages).toBe(2);
      expect(content.pages).toHaveLength(2);
      const kept = (marker: string) =>
        content.text.match(new RegExp(`\\b${marker}\\d{3}`, 'g'))?.length ?? 0;
      expect(kept('XP')).toBe(15 - omissions.experiences);
      expect(kept('EDU')).toBe(15 - omissions.educations);
      expect(kept('PRJ')).toBe(12 - omissions.projects);
      expect(kept('CAT')).toBe(SKILLS_MAX_COUNT - omissions.skillCategories);
      expect(omissions.shortenedDescriptions).toBe(
        kept('XP') + kept('EDU') + kept('PRJ'),
      );
      expect(content.text.match(/…/g) ?? []).toHaveLength(
        omissions.shortenedDescriptions,
      );
      expect(
        omissions.experiences + omissions.educations + omissions.projects,
      ).toBeGreaterThan(0);
      for (const page of content.pages) {
        for (const { x, width, y } of page.items) {
          expect(x + width).toBeLessThanOrEqual(page.width);
          expect(y).toBeGreaterThan(0);
        }
      }
      expect(content.text).toContain('site9.example');
    },
    60_000,
  );

  it('gives its thread no environment variable and a bounded heap', async () => {
    await generator.generate(bare({}));
    expect(threads.at(-1)).toMatchObject({
      env: {},
      resourceLimits: { maxOldGenerationSizeMb: MAX_CV_WORKER_HEAP_MB },
    });
  });

  it('writes a hostile content as plain text, without its hidden characters nor its unsafe addresses', async () => {
    const markup = '<script>alert(1)</script> ) Tj ET (x) \\';
    const request = bare({
      headline: `${markup} a\u202Eb\u200Bc\u0007d`,
    });
    request.content.links = [
      { kind: 'website', url: 'javascript:alert(1)' },
      { kind: 'github', url: 'http://github.com/camille' },
    ] as Link[];
    request.projects = [
      {
        name: 'Projet',
        published: true,
        description: {},
        stack: [],
        demoUrl: 'javascript:alert(1)',
        repoUrl: 'data:text/html,x',
        bundleKey: null,
      } as unknown as Project,
    ];
    const { pdf } = await generator.generate(request);
    const content = await readCvPdf(pdf);
    expect(content.text).toBe(`Camille Durand ${markup} abc d Projets Projet`);
    expect(content.pages.flatMap((page) => page.links)).toEqual([]);
    expect(pdf.toString('latin1')).not.toMatch(/\/(URI|JavaScript|JS)\b/);
  });

  it('refuses a generation once enough are waiting, then accepts again', async () => {
    const service = new CvGeneratorService(ORIGINS, TEMPLATES);
    const results = await Promise.allSettled(
      Array.from({ length: MAX_WAITING_CV_GENERATIONS + 2 }, () =>
        service.generate(bare({})),
      ),
    );
    const refused = results.filter((result) => result.status === 'rejected');
    expect(refused).toHaveLength(1);
    expect(refused[0].reason).toBeInstanceOf(CvGenerationBusyException);
    await expect(service.generate(bare({}))).resolves.toHaveProperty('pdf');
  }, 30_000);

  it('stops a generation that takes too long, then generates the next', async () => {
    const limits = { timeoutMs: 1, maxHeapMb: MAX_CV_WORKER_HEAP_MB };
    const service = new CvGeneratorService(ORIGINS, TEMPLATES, limits);
    await expect(service.generate(bare({}))).rejects.toThrow(
      new Error('The CV generator took too long'),
    );
    limits.timeoutMs = CV_GENERATION_TIMEOUT_MS;
    await expect(service.generate(bare({}))).resolves.toHaveProperty(
      'pages',
      1,
    );
  });

  it('reports a failure of the generator without any content of the CV', async () => {
    await expect(
      generator.generate(bare({}), {
        ...DEFAULT_CV_STYLE,
        fonts: { display: 'absent' as ThemeFont, text: 'inter' },
      }),
    ).rejects.toThrow(new Error('The CV generator failed: ENOENT'));
  });
});
