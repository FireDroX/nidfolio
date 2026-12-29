import { Inject, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { PageNotFoundException } from '../../common/exceptions/rendering/page-not-found.exception.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { Locale } from '../../portfolios/entities/localized-text.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { PortfolioContent } from '../../portfolios/persistence/portfolio.repository.js';
import { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import { PreviewStore } from '../../previews/services/preview-store.service.js';
import type { PreviewedPortfolio } from '../../previews/services/previews.service.js';
import type { Project } from '../../projects/entities/project.entity.js';
import { ProjectsService } from '../../projects/services/projects.service.js';
import { TemplateRegistryService } from '../../templates/services/template-registry.service.js';
import {
  type AchievementsContext,
  toAchievementsContext,
  toAchievementsPageContext,
} from '../achievements/achievements-context.js';
import type {
  SiteContext,
  SitePageKey,
} from '../interfaces/site-context.interface.js';
import { toPlayPageContext } from '../mappers/play-page.mapper.js';
import {
  exampleAddresses,
  previewAddresses,
  publicAddresses,
  type SiteAddresses,
} from '../mappers/site-addresses.js';
import { SiteContextMapper } from '../mappers/site-context.mapper.js';
import {
  applyConfig,
  listFontFiles,
  listThemeColors,
  writeThemeCss,
} from '../theme/theme.js';
import type { PortfolioConfig, Theme } from '../theme/theme.interface.js';
import { parsePortfolioConfig } from '../theme/theme.validator.js';
import { LiquidRendererService } from './liquid-renderer.service.js';

export interface PreviewPageRequest {
  pageKey: SitePageKey;
  projectSlug: string | null;
  locale: string | null;
  fullPage: boolean;
}

export interface PageRequest extends PreviewPageRequest {
  username: string;
  template: string | null;
}

export interface RenderedPage {
  html: string;
  nonce?: string;
  locale: string;
  frameOrigin: string | null;
}

export interface NotFoundPortfolio {
  username: string;
  achievements: AchievementsContext | null;
}

interface PublishableContent {
  content: PortfolioContent;
  projects: Project[];
}

interface PageSource extends PreviewPageRequest, PublishableContent {
  portfolio: Portfolio;
  templateOverride: string | null;
  templateInAddress?: boolean;
  addresses: SiteAddresses;
  isPreview: boolean;
}

@Injectable()
export class SitePagesService {
  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly portfolios: PortfoliosService,
    private readonly projects: ProjectsService,
    private readonly templates: TemplateRegistryService,
    private readonly renderer: LiquidRendererService,
    private readonly previews: PreviewStore,
  ) {}

  async render(request: PageRequest): Promise<RenderedPage> {
    const portfolio = await this.portfolios.getPublished(request.username);
    return this.renderPortfolio({
      ...request,
      ...(await this.load(portfolio)),
      portfolio,
      templateOverride: this.readTemplateOverride(request.template),
      addresses: publicAddresses(portfolio.username),
      isPreview: false,
    });
  }

  async renderExample(
    portfolio: Portfolio,
    template: string,
    request: PreviewPageRequest,
  ): Promise<RenderedPage> {
    const slug = this.templates.find(template);
    if (slug === undefined) {
      throw new PageNotFoundException();
    }
    return this.renderPortfolio({
      ...request,
      ...(await this.load(portfolio)),
      portfolio,
      templateOverride: slug,
      templateInAddress: true,
      addresses: exampleAddresses(portfolio.username, slug),
      isPreview: true,
    });
  }

  async renderPreview(
    { token, portfolio }: PreviewedPortfolio,
    request: PreviewPageRequest,
  ): Promise<RenderedPage> {
    const loaded = await this.load(portfolio);
    const playerIds = this.previews.syncProjects(
      token,
      loaded.projects
        .filter(({ bundleKey }) => bundleKey !== null)
        .map(({ publicId }) => publicId),
    );
    if (playerIds === null) {
      throw new PageNotFoundException();
    }
    return this.renderPortfolio({
      ...request,
      ...loaded,
      portfolio,
      templateOverride: null,
      addresses: previewAddresses(token, playerIds),
      isPreview: true,
    });
  }

  async load(portfolio: Portfolio): Promise<PublishableContent> {
    const [content, projects] = await Promise.all([
      this.portfolios.getContent(portfolio.id),
      this.projects.findPublished(portfolio.id),
    ]);
    return { content, projects };
  }

  private async renderPortfolio({
    portfolio,
    content,
    projects,
    templateOverride,
    templateInAddress,
    addresses,
    isPreview,
    ...request
  }: PageSource): Promise<RenderedPage> {
    const config = parsePortfolioConfig(portfolio.config);
    const context = SiteContextMapper.toContext({
      portfolio,
      content,
      projects,
      config,
      theme: this.readTheme(portfolio.template.slug, config),
      pageKey: request.pageKey,
      projectSlug: request.projectSlug,
      requestedLocale: request.locale,
      templateOverride: templateInAddress ? null : templateOverride,
      addresses,
      origins: this.origins,
      today: new Date().toISOString().slice(0, 10),
      isPreview,
    });
    if (context === null) {
      throw new PageNotFoundException();
    }
    if (request.fullPage) {
      return this.renderFullPage(context, isPreview);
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
        fonts: listFontFiles(theme),
        achievements,
        preview: isPreview,
      },
    );
    return {
      html,
      nonce,
      locale: context.locale,
      frameOrigin: this.toFrameOrigin(context),
    };
  }

  private async renderFullPage(
    context: SiteContext,
    isPreview: boolean,
  ): Promise<RenderedPage> {
    const { project } = context;
    if (!project?.play_url) {
      throw new PageNotFoundException();
    }
    const html = await this.renderer.renderPlay(
      toPlayPageContext(context, project),
      { preview: isPreview },
    );
    return {
      html,
      locale: context.locale,
      frameOrigin: this.toFrameOrigin(context),
    };
  }

  private toFrameOrigin({ project }: SiteContext): string | null {
    const playerUrl = project?.player_url ?? null;
    return playerUrl === null ? null : new URL(playerUrl).origin;
  }

  async findNotFoundPortfolio(
    username: string,
    locale: Locale,
  ): Promise<NotFoundPortfolio | null> {
    const portfolio = await this.findPublished(username);
    if (portfolio === null) {
      return null;
    }
    const config = parsePortfolioConfig(portfolio.config);
    return {
      username: portfolio.username,
      achievements: config.achievements
        ? toAchievementsContext({
            portfolio,
            config,
            mode: this.readTheme(portfolio.template.slug, config).mode,
            projects: await this.projects.findPublished(portfolio.id),
            locale,
            page: 'not_found',
            projectSlug: null,
          })
        : null,
    };
  }

  readTheme(slug: string, config: PortfolioConfig): Theme {
    return applyConfig(this.templates.getTheme(slug), config);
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

  private readTemplateOverride(slug: string | null): string | null {
    return this.origins.isProduction || slug === null
      ? null
      : (this.templates.find(slug) ?? null);
  }
}
