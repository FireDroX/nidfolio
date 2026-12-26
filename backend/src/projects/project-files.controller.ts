import {
  Controller,
  Get,
  Inject,
  Options,
  Param,
  Req,
  Res,
  UseFilters,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { RateLimit } from '../common/decorators/rate-limit.decorator.js';
import { ProjectNotFoundException } from '../common/exceptions/projects/project-not-found.exception.js';
import { StorageObjectNotFoundException } from '../common/exceptions/storage/storage-object-not-found.exception.js';
import { PROJECTS_ROUTE } from '../common/variables.global.js';
import { projectOrigin } from '../origins/origins.factory.js';
import type { Origins } from '../origins/origins.interface.js';
import { PreviewsService } from '../previews/services/previews.service.js';
import {
  playPath,
  publicAddresses,
} from '../rendering/mappers/site-addresses.js';
import { StoredFileResponder } from '../storage/services/stored-file.responder.js';
import { ProjectFileExceptionFilter } from './filters/project-file-exception.filter.js';
import { writeProjectHeaders } from './project-security.js';
import { ProjectShimService } from './services/project-shim.service.js';
import { ProjectsService } from './services/projects.service.js';

const CACHE_CONTROL = 'no-cache';
const PAGE_TYPE = 'text/html';
const FRAMED_DESTINATIONS: ReadonlySet<string> = new Set(['iframe', 'frame']);
const PREFLIGHT_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Max-Age': '600',
  Vary: 'Sec-Fetch-Dest',
};

@Controller(`${PROJECTS_ROUTE}/:publicId`)
@UseFilters(ProjectFileExceptionFilter)
@RateLimit('projectFiles')
export class ProjectFilesController {
  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly projects: ProjectsService,
    private readonly files: StoredFileResponder,
    private readonly previews: PreviewsService,
    private readonly shim: ProjectShimService,
  ) {}

  @Options(['', '*path'])
  preflight(@Res() response: Response): void {
    response.set(PREFLIGHT_HEADERS).status(204).end();
  }

  @Get(['', '*path'])
  async file(
    @Param('publicId') publicId: string,
    @Param('path') segments: string[] | undefined,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    response.set('Vary', 'Sec-Fetch-Dest');
    const preview = await this.previews.findProject(publicId);
    const findKey = () =>
      preview
        ? this.projects.getPreviewFileKey(
            preview.portfolioId,
            preview.publicId,
            segments ?? [],
          )
        : this.projects.getPublishedFileKey(publicId, segments ?? []);
    const key = await findKey();
    const destination = request.headers['sec-fetch-dest'];
    if (destination === 'document') {
      if (preview) {
        throw new ProjectNotFoundException();
      }
      response
        .set('Cache-Control', 'no-store')
        .redirect(302, await this.findPageAddress(publicId));
      return;
    }
    const { site, app } = this.origins;
    response.set(
      writeProjectHeaders({
        origin: projectOrigin(this.origins, publicId),
        ancestors: preview ? `${site.origin} ${app.origin}` : site.origin,
        fetchMetadata: destination !== undefined,
      }),
    );
    const isFramedPage =
      StoredFileResponder.contentType(key).startsWith(PAGE_TYPE) &&
      (destination === undefined || FRAMED_DESTINATIONS.has(destination));
    const rewrite = isFramedPage
      ? this.shim.rewrite(preview ? null : await this.findPageAddress(publicId))
      : undefined;
    const cacheControl = preview ? 'no-store' : CACHE_CONTROL;
    const send = (file: string) =>
      this.files.send(request, response, file, cacheControl, rewrite);
    try {
      await send(key);
    } catch (error) {
      if (
        !(error instanceof StorageObjectNotFoundException) ||
        response.headersSent
      ) {
        throw error;
      }
      const replacement = await findKey();
      if (replacement === key) {
        throw error;
      }
      await send(replacement);
    }
  }

  private async findPageAddress(publicId: string): Promise<string> {
    const { username, slug } = await this.projects.getPublishedPage(publicId);
    const { basePath } = publicAddresses(username);
    return new URL(playPath(basePath, slug), this.origins.site).href;
  }
}
