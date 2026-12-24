import {
  Body,
  Controller,
  Delete,
  Param,
  Put,
  UseGuards,
} from '@nestjs/common';
import { PortfolioNotFoundException } from '../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { AdminGuard } from '../common/guards/admin.guard.js';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe.js';
import { cleanText } from '../portfolios/clean-text.js';
import type { Portfolio } from '../portfolios/entities/portfolio.entity.js';
import { parseItemId } from '../portfolios/item-id.js';
import { User } from '../users/entities/user.entity.js';
import {
  SUSPEND_PORTFOLIO_SCHEMA,
  SuspendPortfolioDto,
} from './dto/suspend-portfolio.dto.js';
import { SuspensionResponseDto } from './dto/suspension-response.dto.js';
import { PortfolioModerationService } from './services/portfolio-moderation.service.js';

@Controller('admin/portfolios/:id/suspension')
@UseGuards(AdminGuard)
export class AdminPortfoliosController {
  constructor(private readonly moderation: PortfolioModerationService) {}

  @Put()
  async suspend(
    @CurrentAccount() admin: User,
    @Param('id') id: string,
    @Body(new SchemaValidationPipe(SUSPEND_PORTFOLIO_SCHEMA))
    { reason }: SuspendPortfolioDto,
  ): Promise<SuspensionResponseDto> {
    return this.toResponse(
      await this.moderation.suspend(
        this.readId(id),
        admin.id,
        cleanText(reason)!,
      ),
    );
  }

  @Delete()
  async lift(
    @CurrentAccount() admin: User,
    @Param('id') id: string,
  ): Promise<SuspensionResponseDto> {
    return this.toResponse(
      await this.moderation.lift(this.readId(id), admin.id),
    );
  }

  private readId(id: string): number {
    const portfolioId = parseItemId(id);
    if (portfolioId === null) {
      throw new PortfolioNotFoundException();
    }
    return portfolioId;
  }

  private toResponse({
    id,
    username,
    status,
    suspensionReason,
  }: Portfolio): SuspensionResponseDto {
    return { id, username, status, suspensionReason };
  }
}
