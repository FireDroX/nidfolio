import {
  Body,
  Controller,
  Get,
  Put,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { RateLimit } from '../common/decorators/rate-limit.decorator.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe.js';
import type { CvSettings } from '../portfolios/entities/cv-settings.js';
import { toTranslatedText } from '../portfolios/translated-text.js';
import { User } from '../users/entities/user.entity.js';
import { CV_PDF_QUERY_SCHEMA, CvPdfQueryDto } from './dto/cv-pdf-query.dto.js';
import type { CvSettingsResponseDto } from './dto/cv-settings-response.dto.js';
import {
  REPLACE_CV_SETTINGS_SCHEMA,
  ReplaceCvSettingsDto,
} from './dto/replace-cv-settings.dto.js';
import { CvSettingsService } from './services/cv-settings.service.js';

function toResponse({
  title,
  phone,
  projects,
}: CvSettings): CvSettingsResponseDto {
  return { title: toTranslatedText(title), phone, projects };
}

@Controller('portfolio/cv')
@UseGuards(SessionGuard)
export class CvSettingsController {
  constructor(private readonly cv: CvSettingsService) {}

  @Get()
  async find(@CurrentAccount() account: User): Promise<CvSettingsResponseDto> {
    return toResponse(await this.cv.get(account.id));
  }

  @Put()
  async replace(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(REPLACE_CV_SETTINGS_SCHEMA))
    settings: ReplaceCvSettingsDto,
  ): Promise<CvSettingsResponseDto> {
    return toResponse(await this.cv.replace(account.id, settings));
  }

  @Get('pdf')
  @RateLimit('cvGeneration')
  async download(
    @CurrentAccount() account: User,
    @Query(new SchemaValidationPipe(CV_PDF_QUERY_SCHEMA))
    { lang }: CvPdfQueryDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { pdf, omissions, fileName } = await this.cv.generate(
      account.id,
      lang,
    );
    response.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Cv-Omissions': JSON.stringify({
        ...omissions,
        characters: omissions.characters.length,
      }),
    });
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `inline; filename="${fileName}"`,
    });
  }
}
