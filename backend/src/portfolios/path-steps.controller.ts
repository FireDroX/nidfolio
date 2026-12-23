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
import {
  CREATE_PATH_STEP_SCHEMA,
  CreatePathStepDto,
} from './dto/create-path-step.dto.js';
import {
  ORDER_PATH_STEPS_SCHEMA,
  OrderPathStepsDto,
} from './dto/order-path-steps.dto.js';
import type { PathStepResponseDto } from './dto/path-step-response.dto.js';
import {
  UPDATE_PATH_STEP_SCHEMA,
  UpdatePathStepDto,
} from './dto/update-path-step.dto.js';
import type { PathStep } from './entities/path-step.entity.js';
import { PathStepsService } from './services/path-steps.service.js';
import { PortfoliosService } from './services/portfolios.service.js';
import { toTranslatedText } from './translated-text.js';

@Controller('portfolio/path-steps')
@UseGuards(SessionGuard)
export class PathStepsController {
  constructor(
    private readonly portfolios: PortfoliosService,
    private readonly steps: PathStepsService,
  ) {}

  @Get()
  async list(@CurrentAccount() account: User): Promise<PathStepResponseDto[]> {
    const { id } = await this.portfolios.getOwn(account.id);
    const steps = await this.steps.list(id);
    return steps.map((step) => this.toResponse(step));
  }

  @Get(':id')
  async find(
    @CurrentAccount() account: User,
    @Param('id') stepId: string,
  ): Promise<PathStepResponseDto> {
    const { id } = await this.portfolios.getOwn(account.id);
    return this.toResponse(await this.steps.get(id, stepId));
  }

  @Post()
  async create(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(CREATE_PATH_STEP_SCHEMA))
    body: CreatePathStepDto,
  ): Promise<PathStepResponseDto> {
    const portfolio = await this.portfolios.getOwn(account.id);
    return this.toResponse(await this.steps.create(portfolio, body));
  }

  @Put('order')
  async reorder(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(ORDER_PATH_STEPS_SCHEMA))
    { pathSteps }: OrderPathStepsDto,
  ): Promise<PathStepResponseDto[]> {
    const { id } = await this.portfolios.getOwn(account.id);
    const steps = await this.steps.reorder(id, pathSteps);
    return steps.map((step) => this.toResponse(step));
  }

  @Patch(':id')
  async update(
    @CurrentAccount() account: User,
    @Param('id') stepId: string,
    @Body(new SchemaValidationPipe(UPDATE_PATH_STEP_SCHEMA))
    body: UpdatePathStepDto,
  ): Promise<PathStepResponseDto> {
    const { id } = await this.portfolios.getOwn(account.id);
    return this.toResponse(await this.steps.update(id, stepId, body));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @CurrentAccount() account: User,
    @Param('id') stepId: string,
  ): Promise<void> {
    const { id } = await this.portfolios.getOwn(account.id);
    await this.steps.delete(id, stepId);
  }

  private toResponse({
    id,
    kind,
    title,
    place,
    startedOn,
    endedOn,
    description,
    stack,
  }: PathStep): PathStepResponseDto {
    return {
      id,
      kind,
      title: toTranslatedText(title),
      place,
      startedOn,
      endedOn,
      description: toTranslatedText(description),
      stack,
    };
  }
}
