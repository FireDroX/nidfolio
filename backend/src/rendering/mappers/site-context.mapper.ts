import {
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_WIDTH,
} from '../../images/images.constants.js';
import type { Link } from '../../portfolios/entities/link.entity.js';
import type {
  Locale,
  LocalizedText,
} from '../../portfolios/entities/localized-text.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { Skill } from '../../portfolios/entities/skill.entity.js';
import type { PortfolioContent } from '../../portfolios/persistence/portfolio.repository.js';
import type { Project } from '../../projects/entities/project.entity.js';
import type { Origins } from '../../origins/origins.interface.js';
import { projectOrigin } from '../../origins/origins.factory.js';
import { keyVersion } from '../../storage/key-version.js';
import {
  type AvailabilityContext,
  type ContributorContext,
  type LinkContext,
  type LocaleOption,
  type NavItem,
  PAGE_KEYS,
  type PageInfo,
  type PageKey,
  type ProductContext,
  type ProfileContext,
  type ProjectContext,
  type ProjectSummaryContext,
  type ReportLinkContext,
  type SiteContext,
  type SitePageKey,
  type SkillGroupContext,
} from '../interfaces/site-context.interface.js';
import { LOCALE_NAMES, MESSAGES } from '../messages/messages.js';
import {
  type Messages,
  TEMPLATE_MESSAGE_KEYS,
} from '../messages/messages.interface.js';
import type { PortfolioConfig, Theme } from '../theme/theme.interface.js';
import { shareCardVersion, toShareCard } from './share-card.mapper.js';
import { capitalize, formatMonth, formatPeriod } from './site-dates.js';
import {
  displayUrl,
  httpsUrl,
  linkIcon,
  readGithubLogin,
} from './site-links.js';
import {
  pagePath,
  playPath,
  publicPageUrl,
  shareImagePath,
  type SiteAddresses,
} from './site-addresses.js';
import { listLocales, localize, resolveLocale } from './site-locale.js';

const DESCRIPTION_LENGTH = 160;

export interface SiteContextSource {
  portfolio: Portfolio;
  content: PortfolioContent;
  projects: Project[];
  config: PortfolioConfig;
  theme: Theme;
  pageKey: SitePageKey;
  projectSlug: string | null;
  requestedLocale: string | null;
  templateOverride: string | null;
  addresses: SiteAddresses;
  origins: Origins;
  today: string;
  isPreview: boolean;
}

export class SiteContextMapper {
  private readonly locale: Locale;
  private readonly messages: Messages;

  private constructor(private readonly source: SiteContextSource) {
    const { portfolio, requestedLocale } = source;
    this.locale = resolveLocale(portfolio, requestedLocale);
    this.messages = MESSAGES[this.locale];
  }

  static toContext(source: SiteContextSource): SiteContext | null {
    return new SiteContextMapper(source).map();
  }

  static isVisible(page: SitePageKey, config: PortfolioConfig) {
    if (page === 'achievements') {
      return config.achievements === true;
    }
    const key = page === 'project' ? 'projects' : page;
    return key === 'home' || config.pages?.[key] !== false;
  }

  static listVisiblePages(config: PortfolioConfig): PageKey[] {
    return PAGE_KEYS.filter((key) => SiteContextMapper.isVisible(key, config));
  }

  private map(): SiteContext | null {
    const { portfolio, content, config, pageKey, projectSlug } = this.source;
    const visible = SiteContextMapper.listVisiblePages(config);
    const projects = visible.includes('projects') ? this.source.projects : [];
    const project =
      pageKey === 'project'
        ? projects.find(({ slug }) => slug === projectSlug)
        : undefined;
    if (
      !SiteContextMapper.isVisible(pageKey, config) ||
      (pageKey === 'project' && !project)
    ) {
      return null;
    }

    const profile = this.toProfile(portfolio);
    const projectContext = project ? this.toProject(project) : null;
    return {
      base_url: this.source.addresses.basePath,
      username: portfolio.username,
      locale: this.locale,
      locales: this.toLocales(),
      t: this.toTexts(projects.length),
      nav: visible.map((key) => this.toNavItem(key)),
      page: this.toPage(profile, projectContext, project),
      profile,
      availability: this.toAvailability(portfolio),
      links: content.links.flatMap((link) => this.toLink(link)),
      path_steps: content.pathSteps.map((step) => ({
        kind: step.kind,
        kind_label: this.messages.path_kinds[step.kind],
        title: this.localize(step.title) ?? '',
        place: step.place,
        started_on: step.startedOn,
        ended_on: step.endedOn,
        period: formatPeriod(step, this.locale, this.messages),
        description: this.localize(step.description),
        stack: step.stack,
      })),
      skills: this.toSkillGroups(content.skills),
      projects: projects.map((item) => this.toProjectSummary(item)),
      project: projectContext,
      achievements: null,
      report: this.toReportLink(project),
      product: this.toProduct(),
    };
  }

  private localize(text: LocalizedText | null): string | null {
    return localize(text, this.locale, this.source.portfolio.defaultLocale);
  }

  private pagePath(key: SitePageKey): string {
    const { addresses, projectSlug } = this.source;
    return pagePath(addresses.basePath, key, projectSlug);
  }

  private withQuery(pathname: string, locale: Locale = this.locale): string {
    const query = new URLSearchParams();
    if (locale !== this.source.portfolio.defaultLocale) {
      query.set('lang', locale);
    }
    if (this.source.templateOverride) {
      query.set('template', this.source.templateOverride);
    }
    return query.size > 0 ? `${pathname}?${query.toString()}` : pathname;
  }

  private canonicalUrl(locale: Locale): string {
    const { portfolio, origins, pageKey, projectSlug } = this.source;
    return publicPageUrl({
      site: origins.site,
      username: portfolio.username,
      pageKey,
      projectSlug,
      locale,
      defaultLocale: portfolio.defaultLocale,
    });
  }

  private toReportLink(shown: Project | undefined): ReportLinkContext | null {
    const { portfolio, origins, isPreview } = this.source;
    if (isPreview) {
      return null;
    }
    const url = new URL('/report', origins.app);
    url.searchParams.set('portfolio', portfolio.username);
    if (shown) {
      url.searchParams.set('project', shown.slug);
    }
    url.searchParams.set('lang', this.locale);
    return {
      url: url.href,
      label: shown
        ? this.messages.report_project
        : this.messages.report_portfolio,
    };
  }

  private toProduct(): ProductContext {
    const { appName, site } = this.source.origins;
    const url = new URL('/', site);
    url.searchParams.set('lang', this.locale);
    return {
      name: appName,
      url: url.href,
      label: this.messages.made_with(appName),
    };
  }

  private toLocales(): LocaleOption[] {
    return listLocales(this.source.portfolio).map((locale) => ({
      code: locale,
      label: LOCALE_NAMES[locale],
      url: this.withQuery(this.pagePath(this.source.pageKey), locale),
      canonical_url: this.canonicalUrl(locale),
      current: locale === this.locale,
    }));
  }

  private toTexts(projectCount: number): Record<string, string> {
    return {
      ...Object.fromEntries(
        TEMPLATE_MESSAGE_KEYS.map((key) => [key, this.messages[key]]),
      ),
      project_count: this.messages.project_count(projectCount),
      terminal_total: this.messages.terminal_total(projectCount),
      made_with: this.messages.made_with(this.source.origins.appName),
    };
  }

  private toNavItem(key: PageKey): NavItem {
    const { pageKey } = this.source;
    return {
      key,
      label: this.messages[`nav_${key}`],
      url: this.withQuery(this.pagePath(key)),
      current: key === (pageKey === 'project' ? 'projects' : pageKey),
    };
  }

  private toPage(
    profile: ProfileContext,
    project: ProjectContext | null,
    shown: Project | undefined,
  ): PageInfo {
    const { pageKey } = this.source;
    const title =
      pageKey === 'home'
        ? `${profile.name} · ${profile.headline}`
        : `${project?.name ?? this.toPageName(pageKey)} · ${profile.name}`;
    return {
      key: pageKey,
      title,
      description: this.shorten(
        pageKey === 'achievements'
          ? this.messages.achievements_text
          : project?.description || profile.bio || profile.headline,
      ),
      canonical_url: this.canonicalUrl(this.locale),
      image_url: this.shareImageUrl(shown ?? null),
      image_width: SHARE_IMAGE_WIDTH,
      image_height: SHARE_IMAGE_HEIGHT,
      image_alt: shown
        ? this.messages.share_alt_project(shown.name, profile.name)
        : this.messages.share_alt_portfolio(profile.name, profile.headline),
    };
  }

  private shareImageUrl(project: Project | null): string {
    const { portfolio, theme, origins } = this.source;
    const url = new URL(
      shareImagePath(portfolio.username, project?.slug ?? null),
      origins.site,
    );
    if (this.locale !== portfolio.defaultLocale) {
      url.searchParams.set('lang', this.locale);
    }
    const card = toShareCard({
      portfolio,
      project,
      theme,
      locale: this.locale,
      origins,
    });
    url.searchParams.set('v', shareCardVersion(card));
    return url.href;
  }

  private toPageName(key: SitePageKey): string {
    return key === 'achievements'
      ? this.messages.achievements_label
      : this.messages[`nav_${key as PageKey}`];
  }

  private shorten(text: string): string {
    const line = text.replace(/\s+/g, ' ').trim();
    return line.length <= DESCRIPTION_LENGTH
      ? line
      : `${line.slice(0, DESCRIPTION_LENGTH - 1).replace(/\s+\S*$/, '')}…`;
  }

  private toProfile(portfolio: Portfolio): ProfileContext {
    return {
      name: portfolio.displayName,
      headline: this.localize(portfolio.headline) ?? '',
      bio: this.localize(portfolio.bio),
      about: this.localize(portfolio.about),
      avatar_url: this.mediaUrl(
        this.source.addresses.avatarPath,
        portfolio.avatarKey,
      ),
      location: portfolio.location,
      email: portfolio.contactEmail,
    };
  }

  private mediaUrl(pathname: string, key: string | null): string | null {
    return key === null
      ? null
      : `${pathname}?v=${encodeURIComponent(keyVersion(key))}`;
  }

  private imageUrl({ publicId, imageKey }: Project): string | null {
    return this.mediaUrl(
      this.source.addresses.projectImagePath(publicId),
      imageKey,
    );
  }

  private toAvailability(portfolio: Portfolio): AvailabilityContext | null {
    const { lookingFor, availableFrom, durationMonths } = portfolio;
    if (lookingFor === null) {
      return null;
    }
    const typeLabel = this.messages.looking_for[lookingFor];
    const fromLabel =
      availableFrom === null || availableFrom <= this.source.today
        ? this.messages.now
        : this.messages.from(formatMonth(availableFrom, this.locale));
    const durationLabel =
      durationMonths === null ? null : this.messages.months(durationMonths);
    return {
      looking_for: lookingFor,
      label: [
        `${typeLabel} ${fromLabel.charAt(0).toLowerCase()}${fromLabel.slice(1)}`,
        durationLabel,
      ]
        .filter(Boolean)
        .join(' · '),
      type_label: typeLabel,
      from: availableFrom,
      from_label: fromLabel,
      duration_months: durationMonths,
      duration_label: durationLabel,
    };
  }

  private toLink(link: Link): LinkContext[] {
    const url = httpsUrl(link.url);
    return url === null
      ? []
      : [
          {
            kind: link.kind,
            label: link.label,
            url,
            display_url: displayUrl(url),
            icon: linkIcon(link),
          },
        ];
  }

  private toSkillGroups(skills: Skill[]): SkillGroupContext[] {
    const groups = Map.groupBy(skills, ({ category }) => category);
    return [...groups].map(([category, items]) => ({
      category,
      items: items.map(({ name }) => name),
    }));
  }

  private toProjectSummary(project: Project): ProjectSummaryContext {
    const createdOn = project.createdAt.toISOString().slice(0, 10);
    return {
      slug: project.slug,
      url: this.withQuery(
        `${this.source.addresses.basePath}/projects/${project.slug}`,
      ),
      name: project.name,
      description: this.localize(project.description) ?? '',
      type: project.type,
      type_label:
        project.type === null
          ? null
          : this.messages.project_types[project.type],
      stack: project.stack,
      image_url: this.imageUrl(project),
      image_alt: this.messages.image_alt(project.name),
      featured: project.featured,
      source: project.source,
      playable: project.bundleKey !== null,
      created_on: createdOn,
      date_label: capitalize(formatMonth(createdOn, this.locale)),
      short_date_label: formatMonth(createdOn, this.locale, 'short'),
    };
  }

  private toProject(project: Project): ProjectContext {
    return {
      ...this.toProjectSummary(project),
      player_url:
        project.bundleKey === null
          ? null
          : `${projectOrigin(
              this.source.origins,
              this.source.addresses.playerId(project.publicId),
            )}/`,
      play_url:
        project.bundleKey === null
          ? null
          : this.withQuery(
              playPath(this.source.addresses.basePath, project.slug),
            ),
      player_title: this.messages.player_title(project.name),
      repo_url: httpsUrl(project.repoUrl),
      demo_url: httpsUrl(project.demoUrl),
      contributors: project.contributors.map((name) =>
        this.toContributor(name, project),
      ),
    };
  }

  private toContributor(name: string, project: Project): ContributorContext {
    const knownLogins = [
      project.repoUrl,
      ...this.source.content.links.map(({ url }) => url),
    ].map((url) => readGithubLogin(url)?.toLowerCase());
    return {
      name,
      url: knownLogins.includes(name.toLowerCase())
        ? `https://github.com/${name}`
        : null,
    };
  }
}
