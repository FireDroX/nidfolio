import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { errorReason } from '../../common/error-reason.js';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { isRegistrationOpen } from '../../config/registration.js';
import { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { Locale } from '../../portfolios/entities/localized-text.js';
import { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import type {
  LandingContext,
  LandingExample,
} from '../interfaces/landing-context.interface.js';
import { toProductPageContext } from '../mappers/product-page.mapper.js';
import { publicAddresses } from '../mappers/site-addresses.js';
import { SiteContextMapper } from '../mappers/site-context.mapper.js';
import { LANDING_MESSAGES, MESSAGES } from '../messages/messages.js';
import { parsePortfolioConfig } from '../theme/theme.validator.js';
import { LiquidRendererService } from './liquid-renderer.service.js';
import { SitePagesService } from './site-pages.service.js';

const EXAMPLE_PROJECTS = 3;

@Injectable()
export class LandingPageService {
  private readonly logger = new Logger(LandingPageService.name);

  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly config: ConfigService,
    private readonly portfolios: PortfoliosService,
    private readonly pages: SitePagesService,
    private readonly renderer: LiquidRendererService,
    private readonly tracker: ErrorTrackerService,
  ) {}

  async render(locale: Locale, requested: Locale | null): Promise<string> {
    return this.renderer.renderLanding(
      this.toContext(locale, requested, await this.findExample(locale)),
    );
  }

  private toContext(
    locale: Locale,
    requested: Locale | null,
    example: LandingExample | null,
  ): LandingContext {
    const { appName, site } = this.origins;
    const {
      title,
      example_title,
      sign_in_note,
      registration_closed_note,
      ...texts
    } = LANDING_MESSAGES[locale];
    const shared = toProductPageContext(this.origins, '/', locale, requested, {
      title: title(appName),
      description: texts.description,
    });
    return {
      ...shared,
      site_host: site.host,
      t: {
        ...shared.t,
        ...texts,
        sign_in_note: isRegistrationOpen(this.config)
          ? sign_in_note
          : registration_closed_note,
        title: title(appName),
        example_title: example_title(appName),
        playable: MESSAGES[locale].playable,
      },
      example,
    };
  }

  private async findExample(locale: Locale): Promise<LandingExample | null> {
    const username = this.config.get<string>('EXAMPLE_PORTFOLIO')?.trim();
    if (!username) {
      return null;
    }
    try {
      return await this.loadExample(username, locale);
    } catch (error) {
      if (!(error instanceof PortfolioNotFoundException)) {
        this.logger.error(
          `The example portfolio could not be loaded: ${errorReason(error)}`,
        );
        this.tracker.captureUnexpected(error, 'GET /_site');
      }
      return null;
    }
  }

  private async loadExample(
    username: string,
    locale: Locale,
  ): Promise<LandingExample | null> {
    const portfolio = await this.portfolios.getPublished(username);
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
    const { profile, projects, locales } = context;
    return {
      name: profile.name,
      headline: profile.headline,
      avatar_url: profile.avatar_url,
      url: locales.find(({ current }) => current)!.url,
      address: `${this.origins.site.host}/${context.username}`,
      locale: context.locale,
      projects: projects
        .toSorted((a, b) => Number(b.featured) - Number(a.featured))
        .slice(0, EXAMPLE_PROJECTS)
        .map(({ name, type_label, image_url, url, playable }) => ({
          name,
          type_label,
          image_url,
          url,
          playable,
        })),
    };
  }
}
