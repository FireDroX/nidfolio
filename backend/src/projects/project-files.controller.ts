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
import { PROJECTS_ROUTE } from '../common/variables.global.js';
import type { Origins } from '../origins/origins.interface.js';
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
  ) {}

  @Get(['', '*path'])
  async file(
    @Param('publicId') publicId: string,
    @Param('path') segments: string[] | undefined,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const key = await this.projects.getPublishedFileKey(
      publicId,
      segments ?? [],
    );
    response.set({
      'Content-Security-Policy': `frame-ancestors ${this.origins.site.origin}`,
      'Origin-Agent-Cluster': '?1',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    });
    await this.files.send(request, response, key, CACHE_CONTROL);
  }
}
