import { Inject, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { PageNotFoundException } from '../../common/exceptions/rendering/page-not-found.exception.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { Locale } from '../../portfolios/entities/localized-text.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import { ProjectsService } from '../../projects/services/projects.service.js';
import {
  type AchievementsContext,
  toAchievementsContext,
  toAchievementsPageContext,
} from '../achievements/achievements-context.js';
import type { SitePageKey } from '../interfaces/site-context.interface.js';
import { SiteContextMapper } from '../mappers/site-context.mapper.js';
import { applyConfig, listThemeColors, writeThemeCss } from '../theme/theme.js';
import type { PortfolioConfig, Theme } from '../theme/theme.interface.js';
import { parsePortfolioConfig } from '../theme/theme.validator.js';
import { LiquidRendererService } from './liquid-renderer.service.js';
import { TemplateRegistryService } from './template-registry.service.js';

export interface PageRequest {
  username: string;
  pageKey: SitePageKey;
  projectSlug: string | null;
  locale: string | null;
  template: string | null;
}

export interface RenderedPage {
  html: string;
  nonce: string;
  locale: string;
  frameOrigin: string | null;
}

@Injectable()
export class SitePagesService {
  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly portfolios: PortfoliosService,
    private readonly projects: ProjectsService,
    private readonly templates: TemplateRegistryService,
    private readonly renderer: LiquidRendererService,
  ) {}

  async render(request: PageRequest): Promise<RenderedPage> {
    const portfolio = await this.portfolios.getPublished(request.username);
    const [content, projects] = await Promise.all([
      this.portfolios.getContent(portfolio.id),
      this.projects.findPublished(portfolio.id),
    ]);
    const config = parsePortfolioConfig(portfolio.config);
    const templateOverride = this.readTemplateOverride(request.template);
    const context = SiteContextMapper.toContext({
      portfolio,
      content,
      projects,
      config,
      pageKey: request.pageKey,
      projectSlug: request.projectSlug,
      requestedLocale: request.locale,
      templateOverride,
      origins: this.origins,
      today: new Date().toISOString().slice(0, 10),
    });
    if (context === null) {
      throw new PageNotFoundException();
    }

    const slug = templateOverride ?? portfolio.template.slug;
    const theme = this.readTheme(slug, config);
    const nonce = randomBytes(16).toString('base64');
    const achievements = toAchievementsContext({
      portfolio,
      config,
      mode: theme.mode,
      projects,
      locale: context.locale,
      page: request.pageKey,
      projectSlug: request.projectSlug,
    });
    const html = await this.renderer.renderPage(
      slug,
      {
        ...context,
        achievements:
          request.pageKey === 'achievements' && achievements
            ? toAchievementsPageContext(achievements, context.locale)
            : null,
      },
      {
        nonce,
        theme_css: writeThemeCss(theme),
        theme_colors: listThemeColors(theme),
        achievements,
      },
    );
    const playerUrl = context.project?.player_url ?? null;
    return {
      html,
      nonce,
      locale: context.locale,
      frameOrigin: playerUrl === null ? null : new URL(playerUrl).origin,
    };
  }

  async findNotFoundAchievements(
    username: string,
    locale: Locale,
  ): Promise<AchievementsContext | null> {
    const portfolio = await this.findPublished(username);
    if (portfolio === null) {
      return null;
    }
    const config = parsePortfolioConfig(portfolio.config);
    if (!config.achievements) {
      return null;
    }
    return toAchievementsContext({
      portfolio,
      config,
      mode: this.readTheme(portfolio.template.slug, config).mode,
      projects: await this.projects.findPublished(portfolio.id),
      locale,
      page: 'not_found',
      projectSlug: null,
    });
  }

  private async findPublished(username: string): Promise<Portfolio | null> {
    try {
      return await this.portfolios.getPublished(username);
    } catch (error) {
      if (error instanceof PortfolioNotFoundException) {
        return null;
      }
      throw error;
    }
  }

  private readTheme(slug: string, config: PortfolioConfig): Theme {
    return applyConfig(this.templates.getTheme(slug), config);
  }

  private readTemplateOverride(slug: string | null): string | null {
    return !this.origins.isProduction &&
      slug !== null &&
      this.templates.exists(slug)
      ? slug
      : null;
  }
}
