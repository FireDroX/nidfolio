import { Module } from '@nestjs/common';
import { ImagesModule } from '../images/images.module.js';
import { PortfoliosModule } from '../portfolios/portfolios.module.js';
import { PreviewsModule } from '../previews/previews.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { TemplatesModule } from '../templates/templates.module.js';
import { ExamplePortfolioService } from './services/example-portfolio.service.js';
import { LandingPageService } from './services/landing-page.service.js';
import { LegalPagesService } from './services/legal-pages.service.js';
import { LiquidRendererService } from './services/liquid-renderer.service.js';
import { ShareImagesService } from './services/share-images.service.js';
import { SiteAssetsService } from './services/site-assets.service.js';
import { SiteImagesService } from './services/site-images.service.js';
import { SitePagesService } from './services/site-pages.service.js';
import { SitemapService } from './services/sitemap.service.js';
import { ExamplePagesController } from './example-pages.controller.js';
import { IndexingController } from './indexing.controller.js';
import { LandingController } from './landing.controller.js';
import { LegalController } from './legal.controller.js';
import { PreviewPagesController } from './preview-pages.controller.js';
import { SiteAssetsController } from './site-assets.controller.js';
import { SiteController } from './site.controller.js';

@Module({
  imports: [
    ImagesModule,
    PortfoliosModule,
    PreviewsModule,
    ProjectsModule,
    StorageModule,
    TemplatesModule,
  ],
  controllers: [
    LandingController,
    LegalController,
    SiteAssetsController,
    PreviewPagesController,
    ExamplePagesController,
    IndexingController,
    SiteController,
  ],
  providers: [
    ExamplePortfolioService,
    LandingPageService,
    LegalPagesService,
    LiquidRendererService,
    ShareImagesService,
    SiteAssetsService,
    SiteImagesService,
    SitePagesService,
    SitemapService,
  ],
})
export class RenderingModule {}
