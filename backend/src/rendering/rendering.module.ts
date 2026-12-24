import { Module } from '@nestjs/common';
import { PortfoliosModule } from '../portfolios/portfolios.module.js';
import { PreviewsModule } from '../previews/previews.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { TemplatesModule } from '../templates/templates.module.js';
import { LandingPageService } from './services/landing-page.service.js';
import { LiquidRendererService } from './services/liquid-renderer.service.js';
import { SiteAssetsService } from './services/site-assets.service.js';
import { SiteImagesService } from './services/site-images.service.js';
import { SitePagesService } from './services/site-pages.service.js';
import { LandingController } from './landing.controller.js';
import { PreviewPagesController } from './preview-pages.controller.js';
import { SiteAssetsController } from './site-assets.controller.js';
import { SiteController } from './site.controller.js';

@Module({
  imports: [
    PortfoliosModule,
    PreviewsModule,
    ProjectsModule,
    StorageModule,
    TemplatesModule,
  ],
  controllers: [
    LandingController,
    SiteAssetsController,
    PreviewPagesController,
    SiteController,
  ],
  providers: [
    LandingPageService,
    LiquidRendererService,
    SiteAssetsService,
    SiteImagesService,
    SitePagesService,
  ],
})
export class RenderingModule {}
