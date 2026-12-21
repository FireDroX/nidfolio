import { Inject, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PageNotFoundException } from '../../common/exceptions/rendering/page-not-found.exception.js';
import type { Origins } from '../../origins/origins.interface.js';
import { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import { ProjectsService } from '../../projects/services/projects.service.js';
import type { PageKey } from '../interfaces/site-context.interface.js';
import { SiteContextMapper } from '../mappers/site-context.mapper.js';
import { applyConfig, listThemeColors, writeThemeCss } from '../theme/theme.js';
import { parsePortfolioConfig } from '../theme/theme.validator.js';
import { LiquidRendererService } from './liquid-renderer.service.js';
import { TemplateRegistryService } from './template-registry.service.js';

export interface PageRequest {
  username: string;
  pageKey: PageKey | 'project';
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
    const theme = applyConfig(this.templates.getTheme(slug), config);
    const nonce = randomBytes(16).toString('base64');
    const html = await this.renderer.renderPage(slug, context, {
      nonce,
      theme_css: writeThemeCss(theme),
      theme_colors: listThemeColors(theme),
    });
    const playerUrl = context.project?.player_url ?? null;
    return {
      html,
      nonce,
      locale: context.locale,
      frameOrigin: playerUrl === null ? null : new URL(playerUrl).origin,
    };
  }

  private readTemplateOverride(slug: string | null): string | null {
    return !this.origins.isProduction &&
      slug !== null &&
      this.templates.exists(slug)
      ? slug
      : null;
  }
}
