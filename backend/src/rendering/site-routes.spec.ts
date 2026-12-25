import type { Type } from '@nestjs/common';
import {
  METHOD_METADATA,
  MODULE_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants.js';
import { SITE_ROUTE } from '../common/variables.global.js';
import { findUsernameProblem } from '../portfolios/username-rules.js';
import { IndexingController } from './indexing.controller.js';
import { SiteViewsController } from '../views/site-views.controller.js';
import { ViewsModule } from '../views/views.module.js';
import { LandingController } from './landing.controller.js';
import { LegalController } from './legal.controller.js';
import { PreviewPagesController } from './preview-pages.controller.js';
import { RenderingModule } from './rendering.module.js';
import { SiteAssetsController } from './site-assets.controller.js';
import { SiteController } from './site.controller.js';

interface SiteRoute {
  controller: Type;
  segments: string[];
}

function read<T>(key: string, target: object): T {
  return Reflect.getMetadata(key, target) as T;
}

function listRoutes(controller: Type): SiteRoute[] {
  const prototype = controller.prototype as Record<string, object>;
  const base = read<string>(PATH_METADATA, controller);
  return Object.getOwnPropertyNames(prototype)
    .map((name) => prototype[name])
    .filter((handler) => Reflect.hasMetadata(METHOD_METADATA, handler))
    .flatMap((handler) =>
      [read<string | string[]>(PATH_METADATA, handler)].flat(),
    )
    .map((path) => ({
      controller,
      segments: `${base}/${path}`.split('/').filter(Boolean),
    }));
}

const CONTROLLERS = [ViewsModule, RenderingModule]
  .flatMap((module) => read<Type[]>(MODULE_METADATA.CONTROLLERS, module))
  .filter(
    (controller) =>
      read<string>(PATH_METADATA, controller).split('/')[0] === SITE_ROUTE,
  );

const ROUTES = CONTROLLERS.flatMap(listRoutes).map(
  ({ controller, segments }) => ({
    controller,
    segments: segments.slice(1),
  }),
);

describe('addresses of the portfolio site', () => {
  it('are read from every site controller', () => {
    expect(CONTROLLERS).toEqual(
      expect.arrayContaining([
        LandingController,
        LegalController,
        SiteAssetsController,
        PreviewPagesController,
        IndexingController,
        SiteController,
        SiteViewsController,
      ]),
    );
    expect(ROUTES.length).toBeGreaterThan(CONTROLLERS.length);
  });

  it('never hide a username behind their first segment', () => {
    const literals = ROUTES.map(({ segments }) => segments[0]).filter(
      (segment) => segment !== undefined && !/^[:{*]/.test(segment),
    );
    expect(literals).toEqual(
      expect.arrayContaining([
        'assets',
        '_preview',
        '_views',
        'legal',
        'privacy',
        'terms',
        'robots.txt',
        'sitemap.xml',
        'sitemap-:page.xml',
      ]),
    );
    for (const segment of literals) {
      expect(findUsernameProblem(segment), segment).not.toBeNull();
    }
  });

  it('keep the root for the home page', () => {
    expect(ROUTES.filter(({ segments }) => segments.length === 0)).toEqual([
      { controller: LandingController, segments: [] },
    ]);
  });
});
