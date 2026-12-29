import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { errorReason } from '../../common/error-reason.js';
import { EXAMPLE_ROUTE } from '../../common/variables.global.js';
import { isRegistrationOpen } from '../../config/registration.js';
import { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import {
  type Locale,
  LOCALES,
} from '../../portfolios/entities/localized-text.js';
import { ProjectsService } from '../../projects/services/projects.service.js';
import { TemplateRegistryService } from '../../templates/services/template-registry.service.js';
import { TemplatesService } from '../../templates/services/templates.service.js';
import type {
  LandingContext,
  LandingExample,
  LandingOffer,
  LandingTemplate,
} from '../interfaces/landing-context.interface.js';
import { toProductPageContext } from '../mappers/product-page.mapper.js';
import { publicAddresses } from '../mappers/site-addresses.js';
import { SiteContextMapper } from '../mappers/site-context.mapper.js';
import { LANDING_MESSAGES, LOCALE_NAMES } from '../messages/messages.js';
import { parsePortfolioConfig } from '../theme/theme.validator.js';
import { ExamplePortfolioService } from './example-portfolio.service.js';
import { LiquidRendererService } from './liquid-renderer.service.js';
import { SitePagesService } from './site-pages.service.js';

const FREE_PLAN = 'free';
const BYTES_PER_UNIT = 1024 * 1024;

interface AvailableTemplate {
  slug: string;
  name: string;
  free: boolean;
}

@Injectable()
export class LandingPageService {
  private readonly logger = new Logger(LandingPageService.name);

  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly config: ConfigService,
    private readonly examples: ExamplePortfolioService,
    private readonly pages: SitePagesService,
    private readonly renderer: LiquidRendererService,
    private readonly projects: ProjectsService,
    private readonly templates: TemplatesService,
    private readonly registry: TemplateRegistryService,
    private readonly tracker: ErrorTrackerService,
  ) {}

  async render(locale: Locale, requested: Locale | null): Promise<string> {
    const [example, templates] = await Promise.all([
      this.examples.read((portfolio) => this.toExample(portfolio, locale)),
      this.findTemplates(),
    ]);
    return this.renderer.renderLanding(
      this.toContext(locale, requested, {
        example,
        templates: example
          ? this.toTemplateLinks(templates, example.template, locale)
          : [],
        offer: await this.findOffer(templates, locale),
      }),
    );
  }

  private toContext(
    locale: Locale,
    requested: Locale | null,
    content: Pick<LandingContext, 'example' | 'templates' | 'offer'>,
  ): LandingContext {
    const { appName, site } = this.origins;
    const texts = LANDING_MESSAGES[locale];
    const shared = toProductPageContext(this.origins, '/', locale, requested, {
      title: texts.title(appName),
      description: texts.description,
    });
    const sections = [
      {
        label: texts.section_example,
        anchor: 'example',
        shown: !!content.example,
      },
      { label: texts.section_play, anchor: 'play', shown: true },
      { label: texts.section_publish, anchor: 'publish', shown: true },
      { label: texts.section_free, anchor: 'free', shown: !!content.offer },
    ];
    return {
      ...shared,
      ...content,
      site_host: site.host,
      sections: sections
        .filter(({ shown }) => shown)
        .map(({ label, anchor }) => ({ label, anchor })),
      samples: LOCALES.map((code) => ({
        ...LANDING_MESSAGES[code].sample,
        locale: code,
        name: LOCALE_NAMES[code],
        current: code === locale,
      })),
      t: {
        ...shared.t,
        ...texts,
        sign_in_note: isRegistrationOpen(this.config)
          ? texts.sign_in_note
          : texts.registration_closed_note,
        title: texts.title(appName),
        example_title: texts.example_title(appName),
        game_score_start: texts.game_score.replace('{count}', '0'),
      },
    };
  }

  private async toExample(
    portfolio: Portfolio,
    locale: Locale,
  ): Promise<LandingExample | null> {
    const config = parsePortfolioConfig(portfolio.config);
    const context = SiteContextMapper.toContext({
      ...(await this.pages.load(portfolio)),
      portfolio,
      config,
      theme: this.pages.readTheme(portfolio.template.slug, config),
      pageKey: 'home',
      projectSlug: null,
      requestedLocale: locale,
      templateOverride: null,
      addresses: publicAddresses(portfolio.username),
      origins: this.origins,
      today: new Date().toISOString().slice(0, 10),
      isPreview: false,
    });
    if (context === null) {
      return null;
    }
    const { profile, locales } = context;
    const { slug } = portfolio.template;
    return {
      name: profile.name,
      headline: profile.headline,
      avatar_url: profile.avatar_url,
      url: locales.find(({ current }) => current)!.url,
      address: `${this.origins.site.host}/${context.username}`,
      locale: context.locale,
      template: slug,
      frame_url: this.toFrameUrl(slug, locale),
    };
  }

  private toFrameUrl(template: string, locale: Locale): string {
    return `/${EXAMPLE_ROUTE}/${template}?lang=${locale}`;
  }

  private toTemplateLinks(
    templates: AvailableTemplate[],
    current: string,
    locale: Locale,
  ): LandingTemplate[] {
    return templates.map(({ slug, name, free }) => ({
      slug,
      label: free ? name : `${name} (Pro)`,
      url: this.toFrameUrl(slug, locale),
      current: slug === current,
    }));
  }

  private async findTemplates(): Promise<AvailableTemplate[]> {
    try {
      const templates = await this.templates.findAvailable();
      return templates.filter(
        ({ slug }) => this.registry.find(slug) !== undefined,
      );
    } catch (error) {
      this.report('The templates could not be listed', error);
      return [];
    }
  }

  private async findOffer(
    templates: AvailableTemplate[],
    locale: Locale,
  ): Promise<LandingOffer | null> {
    if (templates.length === 0) {
      return null;
    }
    const texts = LANDING_MESSAGES[locale];
    const size = (bytes: string) =>
      `${Math.round(Number(bytes) / BYTES_PER_UNIT)} ${texts.size_unit}`;
    try {
      const plan = await this.projects.findPlanByCode(FREE_PLAN);
      return {
        max_projects: String(plan.maxProjects ?? texts.free_unlimited),
        templates: templates.filter(({ free }) => free).length,
        bundle_size: size(plan.maxBundleBytes),
        bundle_note: texts.free_bundle(size(plan.maxStorageBytes)),
        paid_note: texts.paid_note(
          templates.filter(({ free }) => !free).map(({ name }) => name),
        ),
      };
    } catch (error) {
      this.report('The free plan could not be read', error);
      return null;
    }
  }

  private report(message: string, error: unknown): void {
    this.logger.error(`${message}: ${errorReason(error)}`);
    this.tracker.captureUnexpected(error, 'GET /_site');
  }
}
