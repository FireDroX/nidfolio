import { Module } from '@nestjs/common';
import { TEMPLATES_ROOT } from '../common/paths.js';
import { PortfoliosModule } from '../portfolios/portfolios.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { LiquidRendererService } from './services/liquid-renderer.service.js';
import { SiteAssetsService } from './services/site-assets.service.js';
import { SitePagesService } from './services/site-pages.service.js';
import { TemplateRegistryService } from './services/template-registry.service.js';
import { SiteAssetsController } from './site-assets.controller.js';
import { SiteController } from './site.controller.js';

@Module({
  imports: [PortfoliosModule, ProjectsModule, StorageModule],
  controllers: [SiteAssetsController, SiteController],
  providers: [
    LiquidRendererService,
    SiteAssetsService,
    SitePagesService,
    TemplateRegistryService,
    { provide: 'TemplatesRoot', useValue: TEMPLATES_ROOT },
  ],
})
export class RenderingModule {}
