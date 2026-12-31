import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { RateLimit } from '../common/decorators/rate-limit.decorator.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe.js';
import { User } from '../users/entities/user.entity.js';
import {
  APPLY_CV_IMPORT_SCHEMA,
  ApplyCvImportDto,
} from './dto/apply-cv-import.dto.js';
import {
  CvImportAvailabilityResponseDto,
  CvImportProposalResponseDto,
  CvPendingProposalResponseDto,
  CvPreviousVersionResponseDto,
  CvVersionResponseDto,
} from './dto/cv-import-response.dto.js';
import {
  RESTORE_CV_VERSION_SCHEMA,
  RestoreCvVersionDto,
} from './dto/restore-cv-version.dto.js';
import { CvImportVersionsService } from './services/cv-import-versions.service.js';
import { CvImportsService } from './services/cv-imports.service.js';

@Controller('cv-imports')
@UseGuards(SessionGuard)
export class CvImportsController {
  constructor(
    private readonly imports: CvImportsService,
    private readonly versions: CvImportVersionsService,
  ) {}

  @Get()
  availability(): CvImportAvailabilityResponseDto {
    return this.imports.availability();
  }

  @Get('proposal')
  findProposal(
    @CurrentAccount() account: User,
  ): Promise<CvPendingProposalResponseDto> {
    return this.imports.findProposal(account.id);
  }

  @Post()
  @RateLimit('cvImport')
  propose(
    @CurrentAccount() account: User,
    @Req() request: Request,
  ): Promise<CvImportProposalResponseDto> {
    return this.imports.propose(account.id, request);
  }

  @Post('apply')
  @HttpCode(HttpStatus.OK)
  apply(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(APPLY_CV_IMPORT_SCHEMA))
    choices: ApplyCvImportDto,
  ): Promise<CvVersionResponseDto> {
    return this.versions.apply(account.id, choices);
  }

  @Get('previous-version')
  async findPreviousVersion(
    @CurrentAccount() account: User,
  ): Promise<CvPreviousVersionResponseDto> {
    return { previousVersion: await this.versions.find(account.id) };
  }

  @Post('previous-version/restore')
  @HttpCode(HttpStatus.NO_CONTENT)
  restore(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(RESTORE_CV_VERSION_SCHEMA))
    { discardChanges = false }: RestoreCvVersionDto,
  ): Promise<void> {
    return this.versions.restore(account.id, discardChanges);
  }
}
