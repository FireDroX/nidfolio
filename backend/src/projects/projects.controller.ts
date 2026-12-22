import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe.js';
import type { Origins } from '../origins/origins.interface.js';
import { PortfoliosService } from '../portfolios/services/portfolios.service.js';
import { User } from '../users/entities/user.entity.js';
import {
  CREATE_PROJECT_SCHEMA,
  CreateProjectDto,
} from './dto/create-project.dto.js';
import {
  ORDER_PROJECTS_SCHEMA,
  OrderProjectsDto,
} from './dto/order-projects.dto.js';
import { ProjectResponseDto } from './dto/project-response.dto.js';
import {
  UPDATE_PROJECT_SCHEMA,
  UpdateProjectDto,
} from './dto/update-project.dto.js';
import type { Project } from './entities/project.entity.js';
import { OwnedProjectsService } from './services/owned-projects.service.js';

@Controller('portfolio/projects')
@UseGuards(SessionGuard)
export class ProjectsController {
  constructor(
    private readonly portfolios: PortfoliosService,
    private readonly projects: OwnedProjectsService,
    @Inject('Origins') private readonly origins: Origins,
  ) {}

  @Get()
  async list(@CurrentAccount() account: User): Promise<ProjectResponseDto[]> {
    const { id, username } = await this.portfolios.getOwn(account.id);
    const projects = await this.projects.list(id);
    return projects.map((project) => this.toResponse(project, username));
  }

  @Get(':publicId')
  async find(
    @CurrentAccount() account: User,
    @Param('publicId') publicId: string,
  ): Promise<ProjectResponseDto> {
    const { id, username } = await this.portfolios.getOwn(account.id);
    return this.toResponse(await this.projects.get(id, publicId), username);
  }

  @Post()
  async create(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(CREATE_PROJECT_SCHEMA))
    body: CreateProjectDto,
  ): Promise<ProjectResponseDto> {
    const { id, username } = await this.portfolios.getOwn(account.id);
    return this.toResponse(await this.projects.create(id, body), username);
  }

  @Put('order')
  async reorder(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(ORDER_PROJECTS_SCHEMA))
    { projects: publicIds }: OrderProjectsDto,
  ): Promise<ProjectResponseDto[]> {
    const { id, username } = await this.portfolios.getOwn(account.id);
    const projects = await this.projects.reorder(id, publicIds);
    return projects.map((project) => this.toResponse(project, username));
  }

  @Patch(':publicId')
  async update(
    @CurrentAccount() account: User,
    @Param('publicId') publicId: string,
    @Body(new SchemaValidationPipe(UPDATE_PROJECT_SCHEMA))
    body: UpdateProjectDto,
  ): Promise<ProjectResponseDto> {
    const { id, username } = await this.portfolios.getOwn(account.id);
    return this.toResponse(
      await this.projects.update(id, publicId, body),
      username,
    );
  }

  @Delete(':publicId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @CurrentAccount() account: User,
    @Param('publicId') publicId: string,
  ): Promise<void> {
    const { id } = await this.portfolios.getOwn(account.id);
    await this.projects.delete(id, publicId);
  }

  private toResponse(
    {
      publicId,
      slug,
      name,
      description,
      type,
      source,
      stack,
      contributors,
      repoUrl,
      demoUrl,
      bundleKey,
      published,
      featured,
      createdAt,
      updatedAt,
    }: Project,
    username: string,
  ): ProjectResponseDto {
    return {
      publicId,
      slug,
      name,
      description,
      type,
      source,
      stack,
      contributors,
      repoUrl,
      demoUrl,
      url: new URL(`${username}/projects/${slug}`, this.origins.site).href,
      playable: bundleKey !== null,
      published,
      featured,
      createdAt,
      updatedAt,
    };
  }
}
