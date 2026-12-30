import { Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { RateLimit } from '../common/decorators/rate-limit.decorator.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { User } from '../users/entities/user.entity.js';
import {
  CvImportAvailabilityResponseDto,
  CvImportProposalResponseDto,
} from './dto/cv-import-response.dto.js';
import { CvImportsService } from './services/cv-imports.service.js';

@Controller('cv-imports')
@UseGuards(SessionGuard)
export class CvImportsController {
  constructor(private readonly imports: CvImportsService) {}

  @Get()
  availability(): CvImportAvailabilityResponseDto {
    return this.imports.availability();
  }

  @Post()
  @RateLimit('cvImport')
  propose(
    @CurrentAccount() account: User,
    @Req() request: Request,
  ): Promise<CvImportProposalResponseDto> {
    return this.imports.propose(account.id, request);
  }
}
