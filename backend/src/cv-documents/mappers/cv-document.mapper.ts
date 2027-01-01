import type { Link, LinkKind } from '../../portfolios/entities/link.entity.js';
import type {
  Locale,
  LocalizedText,
} from '../../portfolios/entities/localized-text.js';
import type { PathStep } from '../../portfolios/entities/path-step.entity.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { Skill } from '../../portfolios/entities/skill.entity.js';
import type { PortfolioContent } from '../../portfolios/persistence/portfolio.repository.js';
import type { Project } from '../../projects/entities/project.entity.js';
import { publicPageUrl } from '../../rendering/mappers/site-addresses.js';
import {
  formatMonth,
  LANGUAGE_TAGS,
} from '../../rendering/mappers/site-dates.js';
import { displayUrl, httpsUrl } from '../../rendering/mappers/site-links.js';
import {
  localize,
  resolveLocale,
} from '../../rendering/mappers/site-locale.js';
import type { PortfolioConfig } from '../../rendering/theme/theme.interface.js';
import type {
  CvContactLine,
  CvDocument,
  CvEntriesKind,
  CvEntry,
  CvPart,
  CvSection,
  CvSkillCategory,
} from '../cv-document.interface.js';
import type { CvMessages } from '../messages/messages.interface.js';
import { CV_MESSAGES } from '../messages/messages.js';

const LINK_KINDS = [
  'linkedin',
  'github',
  'website',
] as const satisfies LinkKind[];

export interface CvDocumentSource {
  portfolio: Portfolio;
  content: PortfolioContent;
  projects: Project[];
  locale: Locale;
  title: LocalizedText | null;
  phone: string | null;
  site: URL;
  today: string;
}

function paragraphs(text: string | null): string[] {
  return (text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function linkPart(url: string): CvPart {
  return { text: displayUrl(url), url: new URL(url).href };
}

function dialledNumber(phone: string): string {
  const keepDialled = (text: string) => text.replace(/[^\d+]/g, '');
  const number = keepDialled(phone);
  return number.startsWith('+')
    ? keepDialled(phone.replace('(0)', ''))
    : number;
}

function recency({ startedOn, endedOn }: PathStep): string[] {
  const rank = endedOn ? '1' : startedOn ? '2' : '0';
  return [rank, endedOn ?? '', startedOn ?? ''];
}

function mostRecentFirst(first: PathStep, second: PathStep): number {
  const other = recency(second);
  for (const [index, value] of recency(first).entries()) {
    if (value !== other[index]) {
      return value < other[index] ? 1 : -1;
    }
  }
  return 0;
}

class CvDocumentMapper {
  private readonly messages: CvMessages;

  constructor(private readonly source: CvDocumentSource) {
    this.messages = CV_MESSAGES[source.locale];
  }

  map(): CvDocument {
    const { portfolio, locale, title } = this.source;
    return {
      locale,
      language: LANGUAGE_TAGS[locale],
      username: portfolio.username,
      name: portfolio.displayName,
      jobTitle: this.localize(title) ?? this.localize(portfolio.headline) ?? '',
      labels: {
        separator: this.messages.separator,
        technologies: this.messages.technologies,
      },
      contacts: this.toContacts(),
      availability: this.toAvailability(),
      sections: this.toSections(),
    };
  }

  private localize(text: LocalizedText | null): string | null {
    return localize(
      text,
      this.source.locale,
      this.source.portfolio.defaultLocale,
    );
  }

  private toContacts(): CvContactLine[] {
    const { portfolio, content, phone } = this.source;
    const main: CvPart[] = [];
    if (portfolio.contactEmail) {
      const url = new URL(`mailto:${portfolio.contactEmail}`).href;
      main.push({ text: portfolio.contactEmail, url });
    }
    if (phone?.trim()) {
      const number = dialledNumber(phone);
      main.push({ text: phone, url: number ? `tel:${number}` : null });
    }
    if (portfolio.location) {
      main.push({ text: portfolio.location, url: null });
    }
    return [
      ...(main.length ? [{ label: null, parts: main }] : []),
      ...this.toLinkLines(content.links),
      ...this.toPortfolioLine(),
    ];
  }

  private toLinkLines(links: Link[]): CvContactLine[] {
    return LINK_KINDS.flatMap((kind) =>
      links
        .filter((link) => link.kind === kind && httpsUrl(link.url))
        .map(({ url }) => ({
          label: this.messages.links[kind],
          parts: [linkPart(url)],
        })),
    );
  }

  private toPortfolioLine(): CvContactLine[] {
    if (this.source.portfolio.status !== 'published') {
      return [];
    }
    return [
      {
        label: this.messages.links.portfolio,
        parts: [linkPart(this.pageUrl(null))],
      },
    ];
  }

  private pageUrl(projectSlug: string | null): string {
    const { portfolio, site, locale } = this.source;
    return publicPageUrl({
      site,
      username: portfolio.username,
      pageKey: projectSlug === null ? 'home' : 'project',
      projectSlug,
      locale: resolveLocale(portfolio, locale),
      defaultLocale: portfolio.defaultLocale,
    });
  }

  private toAvailability(): string | null {
    const { portfolio, locale, today } = this.source;
    const { lookingFor, availableFrom, durationMonths } = portfolio;
    if (lookingFor === null) {
      return null;
    }
    const when =
      availableFrom !== null && availableFrom > today
        ? this.messages.availableFrom(formatMonth(availableFrom, locale))
        : this.messages.availableNow;
    return `${this.messages.seeking(lookingFor, durationMonths)}${when}`;
  }

  private toSections(): CvSection[] {
    const { portfolio } = this.source;
    const { headings } = this.messages;
    const bio = paragraphs(this.localize(portfolio.bio));
    const categories = this.toSkillCategories(this.source.content.skills);
    const sections: CvSection[] = [];
    if (bio.length) {
      sections.push({
        kind: 'profile',
        heading: headings.profile,
        paragraphs: bio,
      });
    }
    const entries: [CvEntriesKind, CvEntry[]][] = [
      ['experience', this.toSteps('experience')],
      ['education', this.toSteps('education')],
      ['projects', this.toProjects()],
    ];
    for (const [kind, list] of entries) {
      if (list.length) {
        sections.push({ kind, heading: headings[kind], entries: list });
      }
    }
    if (categories.length) {
      sections.push({ kind: 'skills', heading: headings.skills, categories });
    }
    return sections;
  }

  private toSteps(kind: 'experience' | 'education'): CvEntry[] {
    return this.source.content.pathSteps
      .filter((step) => step.kind === kind)
      .sort(mostRecentFirst)
      .map((step) => ({
        title: this.localize(step.title) ?? '',
        subtitle: [step.place, this.toPeriod(step)].filter(
          (value): value is string => Boolean(value),
        ),
        description: paragraphs(this.localize(step.description)),
        technologies: step.stack,
        link: null,
      }));
  }

  private toPeriod({ startedOn, endedOn }: PathStep): string | null {
    const month = (date: string) =>
      formatMonth(date, this.source.locale, '2-digit');
    if (startedOn && endedOn) {
      return `${month(startedOn)} – ${month(endedOn)}`;
    }
    if (startedOn) {
      return startedOn > this.source.today
        ? this.messages.from(month(startedOn))
        : `${month(startedOn)} – ${this.messages.today}`;
    }
    return endedOn ? month(endedOn) : null;
  }

  private toProjects(): CvEntry[] {
    return this.source.projects
      .filter((project) => project.published)
      .map((project) => {
        const url = this.toProjectUrl(project);
        return {
          title: project.name,
          subtitle: [],
          description: paragraphs(this.localize(project.description)),
          technologies: project.stack,
          link: url === null ? null : linkPart(url),
        };
      });
  }

  private toProjectUrl(project: Project): string | null {
    const { status, config } = this.source.portfolio;
    const demo = httpsUrl(project.demoUrl);
    if (demo) {
      return demo;
    }
    const playable =
      status === 'published' &&
      project.bundleKey !== null &&
      (config as unknown as PortfolioConfig).pages?.projects !== false;
    return playable ? this.pageUrl(project.slug) : httpsUrl(project.repoUrl);
  }

  private toSkillCategories(skills: Skill[]): CvSkillCategory[] {
    return Array.from(
      Map.groupBy(skills, ({ category }) => category),
      ([name, items]) => ({ name, items: items.map((skill) => skill.name) }),
    );
  }
}

export function toCvDocument(source: CvDocumentSource): CvDocument {
  return new CvDocumentMapper(source).map();
}
