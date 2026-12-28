import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { RateLimit } from '../common/decorators/rate-limit.decorator.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe.js';
import type { Origins } from '../origins/origins.interface.js';
import { TemplatesService } from '../templates/services/templates.service.js';
import { User } from '../users/entities/user.entity.js';
import {
  CREATE_PORTFOLIO_SCHEMA,
  CreatePortfolioDto,
} from './dto/create-portfolio.dto.js';
import { PortfolioResponseDto } from './dto/portfolio-response.dto.js';
import {
  UPDATE_APPEARANCE_SCHEMA,
  UpdateAppearanceDto,
} from './dto/update-appearance.dto.js';
import {
  USERNAME_AVAILABILITY_QUERY_SCHEMA,
  UsernameAvailabilityQueryDto,
} from './dto/username-availability-query.dto.js';
import { UsernameAvailabilityResponseDto } from './dto/username-availability-response.dto.js';
import type { Portfolio } from './entities/portfolio.entity.js';
import { PortfoliosService } from './services/portfolios.service.js';

@Controller('portfolio')
@UseGuards(SessionGuard)
export class PortfoliosController {
  constructor(
    private readonly portfolios: PortfoliosService,
    private readonly templates: TemplatesService,
    @Inject('Origins') private readonly origins: Origins,
  ) {}

  @Get('username-availability')
  @RateLimit('usernameCheck')
  async usernameAvailability(
    @Query(new SchemaValidationPipe(USERNAME_AVAILABILITY_QUERY_SCHEMA))
    { username }: UsernameAvailabilityQueryDto,
  ): Promise<UsernameAvailabilityResponseDto> {
    return { status: await this.portfolios.getUsernameStatus(username) };
  }

  @Get()
  async find(@CurrentAccount() account: User): Promise<PortfolioResponseDto> {
    return this.toResponse(await this.portfolios.getOwn(account.id));
  }

  @Post()
  async create(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(CREATE_PORTFOLIO_SCHEMA))
    { username, template }: CreatePortfolioDto,
  ): Promise<PortfolioResponseDto> {
    return this.toResponse(
      await this.portfolios.create(account, username, template),
    );
  }

  @Patch('appearance')
  async updateAppearance(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(UPDATE_APPEARANCE_SCHEMA))
    appearance: UpdateAppearanceDto,
  ): Promise<PortfolioResponseDto> {
    return this.toResponse(
      await this.portfolios.updateAppearance(account, appearance),
    );
  }

  @Put('publication')
  async publish(
    @CurrentAccount() account: User,
  ): Promise<PortfolioResponseDto> {
    return this.toResponse(await this.portfolios.publish(account.id));
  }

  @Delete('publication')
  async unpublish(
    @CurrentAccount() account: User,
  ): Promise<PortfolioResponseDto> {
    return this.toResponse(await this.portfolios.unpublish(account.id));
  }

  @Put('link-copy')
  @HttpCode(HttpStatus.NO_CONTENT)
  async recordLinkCopy(@CurrentAccount() account: User): Promise<void> {
    await this.portfolios.recordLinkCopy(account.id);
  }

  private toResponse({
    username,
    status,
    suspensionReason,
    displayName,
    headline,
    defaultLocale,
    template,
    config,
    firstPublishedAt,
  }: Portfolio): PortfolioResponseDto {
    return {
      username,
      status,
      suspensionReason,
      displayName,
      headline,
      defaultLocale,
      url: new URL(username, this.origins.site).href,
      template: this.templates.describe(template),
      config,
      firstPublishedAt: firstPublishedAt?.toISOString() ?? null,
    };
  }
}
