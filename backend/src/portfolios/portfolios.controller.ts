import {
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { UsernameCheckRateLimit } from '../common/decorators/username-check-rate-limit.decorator.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe.js';
import type { Origins } from '../origins/origins.interface.js';
import { User } from '../users/entities/user.entity.js';
import {
  CREATE_PORTFOLIO_SCHEMA,
  CreatePortfolioDto,
} from './dto/create-portfolio.dto.js';
import { PortfolioResponseDto } from './dto/portfolio-response.dto.js';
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
    @Inject('Origins') private readonly origins: Origins,
  ) {}

  @Get('username-availability')
  @UsernameCheckRateLimit()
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

  private toResponse({
    username,
    status,
    displayName,
    headline,
    defaultLocale,
    template,
  }: Portfolio): PortfolioResponseDto {
    return {
      username,
      status,
      displayName,
      headline,
      defaultLocale,
      url: new URL(username, this.origins.site).href,
      template: { slug: template.slug, name: template.name },
    };
  }
}
