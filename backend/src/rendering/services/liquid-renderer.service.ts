import { Inject, Injectable } from '@nestjs/common';
import { Liquid } from 'liquidjs';
import path from 'node:path';
import { PLATFORM_ROOT } from '../../common/paths.js';
import type { Origins } from '../../origins/origins.interface.js';
import { LIQUID_LIMITS } from '../rendering.constants.js';
import type { AchievementsContext } from '../achievements/achievements-context.js';
import type { LandingContext } from '../interfaces/landing-context.interface.js';
import type { LegalContext } from '../interfaces/legal.interface.js';
import type { PlayPageContext } from '../interfaces/play-page.interface.js';
import type { SiteContext } from '../interfaces/site-context.interface.js';
import type { ThemeColor } from '../theme/theme.interface.js';
import { SiteAssetsService } from './site-assets.service.js';
import { techIcon } from './tech-icon.js';

export interface PlatformContext {
  nonce: string;
  theme_css: string;
  theme_colors: ThemeColor[];
  fonts: string[];
  achievements: AchievementsContext | null;
  preview: boolean;
}

export interface ErrorPageLink {
  label: string;
  url: string;
}

export interface ErrorPageContext {
  status: number;
  locale: string;
  title: string;
  text: string;
  links: ErrorPageLink[];
  app_name: string;
}

@Injectable()
export class LiquidRendererService {
  private readonly engines = new Map<string, Liquid>();
  private readonly platformEngine: Liquid;

  constructor(
    @Inject('Origins') private readonly origins: Origins,
    @Inject('TemplatesRoot') private readonly templatesRoot: string,
    private readonly assets: SiteAssetsService,
  ) {
    this.platformEngine = this.createEngine(path.join(PLATFORM_ROOT, 'pages'));
  }

  async renderPage(
    slug: string,
    context: SiteContext,
    platform: PlatformContext,
  ): Promise<string> {
    return (await this.templateEngine(slug).renderFile(
      context.page.key,
      context,
      {
        globals: {
          t: context.t,
          locale: context.locale,
          username: context.username,
          platform,
        },
      },
    )) as string;
  }

  async renderPlay(
    context: PlayPageContext,
    { preview }: Pick<PlatformContext, 'preview'>,
  ): Promise<string> {
    return (await this.platformEngine.renderFile('play', context, {
      globals: {
        t: context.t,
        locale: context.locale,
        platform: { preview },
      },
    })) as string;
  }

  async renderError(
    context: ErrorPageContext,
    achievements: AchievementsContext | null = null,
  ): Promise<string> {
    return (await this.platformEngine.renderFile('error', context, {
      globals: { platform: { achievements } },
    })) as string;
  }

  async renderLanding(context: LandingContext): Promise<string> {
    return (await this.platformEngine.renderFile('landing', context)) as string;
  }

  async renderLegal(context: LegalContext): Promise<string> {
    return (await this.platformEngine.renderFile('legal', context)) as string;
  }

  private templateEngine(slug: string): Liquid {
    let engine = this.engines.get(slug);
    if (engine === undefined) {
      engine = this.createEngine(
        path.join(this.templatesRoot, slug),
        path.join(PLATFORM_ROOT, 'pages'),
      );
      engine.registerFilter('asset_url', (file: string) =>
        this.assets.templateUrl(slug, file),
      );
      this.engines.set(slug, engine);
    }
    return engine;
  }

  private createEngine(root: string, ...fallbackPages: string[]): Liquid {
    const engine = new Liquid({
      root: [root, ...fallbackPages],
      layouts: root,
      partials: [path.join(PLATFORM_ROOT, 'partials'), root],
      extname: '.liquid',
      outputEscape: 'escape',
      ownPropertyOnly: true,
      strictFilters: true,
      strictVariables: !this.origins.isProduction,
      lenientIf: true,
      cache: this.origins.isProduction,
      ...LIQUID_LIMITS,
    });
    engine.registerFilter('platform_url', (file: string) =>
      this.assets.platformUrl(file),
    );
    engine.registerFilter('tech_icon', techIcon);
    engine.registerFilter('paragraphs', (text: string | null) =>
      (text ?? '')
        .split(/\r?\n\s*\r?\n/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean),
    );
    return engine;
  }
}
