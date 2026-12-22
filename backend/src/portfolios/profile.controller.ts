import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Put,
  UseGuards,
} from '@nestjs/common';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe.js';
import { User } from '../users/entities/user.entity.js';
import type {
  ProfileResponseDto,
  TranslatedTextDto,
} from './dto/profile-response.dto.js';
import {
  REPLACE_LINKS_SCHEMA,
  ReplaceLinksDto,
} from './dto/replace-links.dto.js';
import {
  UPDATE_AVAILABILITY_SCHEMA,
  UpdateAvailabilityDto,
} from './dto/update-availability.dto.js';
import {
  UPDATE_PROFILE_SCHEMA,
  UpdateProfileDto,
} from './dto/update-profile.dto.js';
import type { LocalizedText } from './entities/localized-text.js';
import { type Profile, ProfileService } from './services/profile.service.js';

@Controller('portfolio')
@UseGuards(SessionGuard)
export class ProfileController {
  constructor(private readonly profiles: ProfileService) {}

  @Get('profile')
  async find(@CurrentAccount() account: User): Promise<ProfileResponseDto> {
    return this.toResponse(await this.profiles.get(account.id));
  }

  @Patch('profile')
  async update(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(UPDATE_PROFILE_SCHEMA))
    update: UpdateProfileDto,
  ): Promise<ProfileResponseDto> {
    return this.toResponse(await this.profiles.update(account.id, update));
  }

  @Put('availability')
  async setAvailability(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(UPDATE_AVAILABILITY_SCHEMA))
    availability: UpdateAvailabilityDto,
  ): Promise<ProfileResponseDto> {
    return this.toResponse(
      await this.profiles.setAvailability(account.id, availability),
    );
  }

  @Delete('availability')
  async clearAvailability(
    @CurrentAccount() account: User,
  ): Promise<ProfileResponseDto> {
    return this.toResponse(await this.profiles.clearAvailability(account.id));
  }

  @Put('links')
  async replaceLinks(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(REPLACE_LINKS_SCHEMA))
    { links }: ReplaceLinksDto,
  ): Promise<ProfileResponseDto> {
    return this.toResponse(await this.profiles.replaceLinks(account.id, links));
  }

  private toResponse({ portfolio, links }: Profile): ProfileResponseDto {
    const { lookingFor, availableFrom, durationMonths } = portfolio;
    return {
      displayName: portfolio.displayName,
      headline: this.toTranslatedText(portfolio.headline),
      bio: this.toTranslatedText(portfolio.bio),
      about: this.toTranslatedText(portfolio.about),
      location: portfolio.location,
      contactEmail: portfolio.contactEmail,
      defaultLocale: portfolio.defaultLocale,
      availability:
        lookingFor === null
          ? null
          : { lookingFor, availableFrom, durationMonths },
      links: links.map(({ kind, label, url }) => ({ kind, label, url })),
    };
  }

  private toTranslatedText(text: LocalizedText | null): TranslatedTextDto {
    return { fr: text?.fr ?? null, en: text?.en ?? null };
  }
}
