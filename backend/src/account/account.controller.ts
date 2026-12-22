import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { SessionCookiesService } from '../auth/services/session-cookies.service.js';
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from '../auth/session-cookies.js';
import { AccountDeletionRateLimit } from '../common/decorators/account-deletion-rate-limit.decorator.js';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe.js';
import { User } from '../users/entities/user.entity.js';
import {
  DELETE_ACCOUNT_SCHEMA,
  DeleteAccountDto,
} from './dto/delete-account.dto.js';
import { AccountDeletionService } from './services/account-deletion.service.js';
import { AccountExportService } from './services/account-export.service.js';

@Controller('account')
@UseGuards(SessionGuard)
export class AccountController {
  constructor(
    private readonly exports: AccountExportService,
    private readonly deletion: AccountDeletionService,
    private readonly sessionCookies: SessionCookiesService,
  ) {}

  @Get('export')
  async export(
    @CurrentAccount() account: User,
    @Res() response: Response,
  ): Promise<void> {
    await this.exports.send(account, response);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @AccountDeletionRateLimit()
  async delete(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(DELETE_ACCOUNT_SCHEMA))
    { confirmation }: DeleteAccountDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.deletion.delete(account.id, confirmation);
    this.sessionCookies.clear(response, ACCESS_TOKEN_COOKIE);
    this.sessionCookies.clear(response, REFRESH_TOKEN_COOKIE);
  }
}
