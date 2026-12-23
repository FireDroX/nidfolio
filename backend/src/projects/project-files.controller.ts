import {
  Controller,
  Get,
  Inject,
  Param,
  Req,
  Res,
  UseFilters,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { StorageObjectNotFoundException } from '../common/exceptions/storage/storage-object-not-found.exception.js';
import { PROJECTS_ROUTE, ROBOTS_POLICY } from '../common/variables.global.js';
import type { Origins } from '../origins/origins.interface.js';
import { PreviewsService } from '../previews/services/previews.service.js';
import { StoredFileResponder } from '../storage/services/stored-file.responder.js';
import { ProjectFileExceptionFilter } from './filters/project-file-exception.filter.js';
import { ProjectsService } from './services/projects.service.js';

const CACHE_CONTROL = 'no-cache';

@Controller(`${PROJECTS_ROUTE}/:publicId`)
@UseFilters(ProjectFileExceptionFilter)
export class ProjectFilesController {
  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly projects: ProjectsService,
    private readonly files: StoredFileResponder,
    private readonly previews: PreviewsService,
  ) {}

  @Get(['', '*path'])
  async file(
    @Param('publicId') publicId: string,
    @Param('path') segments: string[] | undefined,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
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
    const { site, app } = this.origins;
    const ancestors = preview ? `${site.origin} ${app.origin}` : site.origin;
    response.set({
      'Content-Security-Policy': `frame-ancestors ${ancestors}`,
      'Origin-Agent-Cluster': '?1',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      ...(preview && { 'X-Robots-Tag': ROBOTS_POLICY }),
    });
    const cacheControl = preview ? 'no-store' : CACHE_CONTROL;
    try {
      await this.files.send(request, response, key, cacheControl);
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
      await this.files.send(request, response, replacement, cacheControl);
    }
  }
}
