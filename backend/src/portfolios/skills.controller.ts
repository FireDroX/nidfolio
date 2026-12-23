import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe.js';
import { User } from '../users/entities/user.entity.js';
import { CREATE_SKILL_SCHEMA, CreateSkillDto } from './dto/create-skill.dto.js';
import { ORDER_SKILLS_SCHEMA, OrderSkillsDto } from './dto/order-skills.dto.js';
import type { SkillResponseDto } from './dto/skill-response.dto.js';
import { UPDATE_SKILL_SCHEMA, UpdateSkillDto } from './dto/update-skill.dto.js';
import type { Skill } from './entities/skill.entity.js';
import { PortfoliosService } from './services/portfolios.service.js';
import { SkillsService } from './services/skills.service.js';

@Controller('portfolio/skills')
@UseGuards(SessionGuard)
export class SkillsController {
  constructor(
    private readonly portfolios: PortfoliosService,
    private readonly skills: SkillsService,
  ) {}

  @Get()
  async list(@CurrentAccount() account: User): Promise<SkillResponseDto[]> {
    const { id } = await this.portfolios.getOwn(account.id);
    const skills = await this.skills.list(id);
    return skills.map((skill) => this.toResponse(skill));
  }

  @Get(':id')
  async find(
    @CurrentAccount() account: User,
    @Param('id') skillId: string,
  ): Promise<SkillResponseDto> {
    const { id } = await this.portfolios.getOwn(account.id);
    return this.toResponse(await this.skills.get(id, skillId));
  }

  @Post()
  async create(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(CREATE_SKILL_SCHEMA))
    body: CreateSkillDto,
  ): Promise<SkillResponseDto> {
    const { id } = await this.portfolios.getOwn(account.id);
    return this.toResponse(await this.skills.create(id, body));
  }

  @Put('order')
  async reorder(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(ORDER_SKILLS_SCHEMA))
    { skills: ids }: OrderSkillsDto,
  ): Promise<SkillResponseDto[]> {
    const { id } = await this.portfolios.getOwn(account.id);
    const skills = await this.skills.reorder(id, ids);
    return skills.map((skill) => this.toResponse(skill));
  }

  @Patch(':id')
  async update(
    @CurrentAccount() account: User,
    @Param('id') skillId: string,
    @Body(new SchemaValidationPipe(UPDATE_SKILL_SCHEMA))
    body: UpdateSkillDto,
  ): Promise<SkillResponseDto> {
    const { id } = await this.portfolios.getOwn(account.id);
    return this.toResponse(await this.skills.update(id, skillId, body));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @CurrentAccount() account: User,
    @Param('id') skillId: string,
  ): Promise<void> {
    const { id } = await this.portfolios.getOwn(account.id);
    await this.skills.delete(id, skillId);
  }

  private toResponse({ id, category, name }: Skill): SkillResponseDto {
    return { id, category, name };
  }
}
