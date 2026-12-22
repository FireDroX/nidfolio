import { Inject, Injectable } from '@nestjs/common';
import { BlankDisplayNameException } from '../../common/exceptions/portfolios/blank-display-name.exception.js';
import { InvalidAvailabilityDateException } from '../../common/exceptions/portfolios/invalid-availability-date.exception.js';
import { InvalidContactEmailException } from '../../common/exceptions/portfolios/invalid-contact-email.exception.js';
import { InvalidLinkException } from '../../common/exceptions/portfolios/invalid-link.exception.js';
import { MissingHeadlineException } from '../../common/exceptions/portfolios/missing-headline.exception.js';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import {
  AVAILABILITY_DATE_PATTERN,
  CONTACT_EMAIL_PATTERN,
} from '../../common/variables.global.js';
import { cleanText } from '../clean-text.js';
import type { LinkDto } from '../dto/replace-links.dto.js';
import type { UpdateAvailabilityDto } from '../dto/update-availability.dto.js';
import type {
  TranslatedTextChanges,
  UpdateProfileDto,
} from '../dto/update-profile.dto.js';
import type { Link } from '../entities/link.entity.js';
import { LOCALES, type LocalizedText } from '../entities/localized-text.js';
import type { Portfolio } from '../entities/portfolio.entity.js';
import type {
  NewLink,
  PortfolioRepository,
  ProfileChanges,
} from '../persistence/portfolio.repository.js';
import { LINK_URL_MAX_LENGTH } from '../profile.constants.js';

export interface Profile {
  portfolio: Portfolio;
  links: Link[];
}

@Injectable()
export class ProfileService {
  constructor(
    @Inject('PortfoliosRepository')
    private readonly portfolios: PortfolioRepository,
  ) {}

  async get(userId: number): Promise<Profile> {
    return this.withLinks(await this.portfolios.findByUserId(userId));
  }

  async update(userId: number, update: UpdateProfileDto): Promise<Profile> {
    return this.withLinks(
      await this.portfolios.updateByUserId(userId, (portfolio) =>
        mergeProfile(portfolio, update),
      ),
    );
  }

  async setAvailability(
    userId: number,
    {
      lookingFor,
      availableFrom = null,
      durationMonths = null,
    }: UpdateAvailabilityDto,
  ): Promise<Profile> {
    if (availableFrom !== null && !isCalendarDate(availableFrom)) {
      throw new InvalidAvailabilityDateException();
    }
    return this.withLinks(
      await this.portfolios.updateByUserId(userId, () => ({
        lookingFor,
        availableFrom,
        durationMonths,
      })),
    );
  }

  async clearAvailability(userId: number): Promise<Profile> {
    return this.withLinks(
      await this.portfolios.updateByUserId(userId, () => ({
        lookingFor: null,
        availableFrom: null,
        durationMonths: null,
      })),
    );
  }

  async replaceLinks(userId: number, links: LinkDto[]): Promise<Profile> {
    return this.withLinks(
      await this.portfolios.replaceLinks(userId, links.map(toNewLink)),
    );
  }

  private async withLinks(portfolio: Portfolio | null): Promise<Profile> {
    if (portfolio === null) {
      throw new PortfolioNotFoundException();
    }
    const { links } = await this.portfolios.findContent(portfolio.id);
    return { portfolio, links };
  }
}

function mergeProfile(
  current: Portfolio,
  {
    displayName,
    headline,
    bio,
    about,
    location,
    contactEmail,
    defaultLocale,
  }: UpdateProfileDto,
): ProfileChanges {
  const changes: ProfileChanges = {};
  if (displayName !== undefined) {
    const name = cleanText(displayName);
    if (name === null) {
      throw new BlankDisplayNameException();
    }
    changes.displayName = name;
  }
  if (headline !== undefined) {
    changes.headline = mergeText(current.headline, headline);
  }
  if (bio !== undefined) {
    changes.bio = nullWhenEmpty(mergeText(current.bio, bio));
  }
  if (about !== undefined) {
    changes.about = nullWhenEmpty(mergeText(current.about, about));
  }
  if (location !== undefined) {
    changes.location = cleanText(location);
  }
  if (contactEmail !== undefined) {
    changes.contactEmail = readContactEmail(contactEmail);
  }
  if (defaultLocale !== undefined) {
    changes.defaultLocale = defaultLocale;
  }
  const merged = { ...current, ...changes };
  if (!merged.headline[merged.defaultLocale]?.trim()) {
    throw new MissingHeadlineException();
  }
  return changes;
}

function mergeText(
  current: LocalizedText | null,
  changes: TranslatedTextChanges,
): LocalizedText {
  const merged: LocalizedText = { ...current };
  for (const locale of LOCALES) {
    const value = changes[locale];
    if (value === undefined) {
      continue;
    }
    const text = cleanText(value);
    if (text === null) {
      delete merged[locale];
    } else {
      merged[locale] = text;
    }
  }
  return merged;
}

function nullWhenEmpty(text: LocalizedText): LocalizedText | null {
  return Object.keys(text).length > 0 ? text : null;
}

function readContactEmail(value: string | null): string | null {
  const email = cleanText(value);
  if (email !== null && !CONTACT_EMAIL_PATTERN.test(email)) {
    throw new InvalidContactEmailException();
  }
  return email;
}

function isCalendarDate(value: string): boolean {
  if (!AVAILABILITY_DATE_PATTERN.test(value)) {
    return false;
  }
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}

function toNewLink({ kind, label, url }: LinkDto): NewLink {
  const text = cleanText(label);
  const parsed = URL.parse(url);
  if (
    text === null ||
    parsed === null ||
    parsed.protocol !== 'https:' ||
    parsed.username !== '' ||
    parsed.password !== '' ||
    parsed.href.length > LINK_URL_MAX_LENGTH
  ) {
    throw new InvalidLinkException();
  }
  return { kind, label: text, url: parsed.href };
}
