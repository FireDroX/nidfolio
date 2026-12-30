import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CLOUDFLARE_AI_KEYS } from '../../common/variables.global.js';
import { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { Locale } from '../../portfolios/entities/localized-text.js';
import type {
  LegalContext,
  LegalDetails,
  LegalPage,
} from '../interfaces/legal.interface.js';
import { toProductPageContext } from '../mappers/product-page.mapper.js';
import { formatDay } from '../mappers/site-dates.js';
import { LEGAL_MESSAGES } from '../messages/messages.js';
import {
  CV_IMPORT_UPDATED_ON,
  LEGAL_UPDATED_ON,
} from '../rendering.constants.js';
import { LiquidRendererService } from './liquid-renderer.service.js';

@Injectable()
export class LegalPagesService {
  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly config: ConfigService,
    private readonly renderer: LiquidRendererService,
    private readonly tracker: ErrorTrackerService,
  ) {}

  render(
    page: LegalPage,
    locale: Locale,
    requested: Locale | null,
  ): Promise<string> {
    return this.renderer.renderLegal(this.toContext(page, locale, requested));
  }

  private toContext(
    page: LegalPage,
    locale: Locale,
    requested: Locale | null,
  ): LegalContext {
    const { updated_on, contents_label, translation_notice, documents } =
      LEGAL_MESSAGES[locale];
    const details = this.readDetails(locale);
    const document = documents[page](details);
    const baseDate = LEGAL_UPDATED_ON[page];
    const updatedOn =
      page === 'privacy' &&
      details.cvImportModel &&
      CV_IMPORT_UPDATED_ON > baseDate
        ? CV_IMPORT_UPDATED_ON
        : baseDate;
    const title = `${document.title} · ${this.origins.appName}`;
    const shared = toProductPageContext(
      this.origins,
      `/${page}`,
      locale,
      requested,
      { title, description: document.description },
    );
    return {
      ...shared,
      title,
      updated_on: updatedOn,
      updated_on_label: formatDay(updatedOn, locale),
      document,
      t: { ...shared.t, updated_on, contents_label, translation_notice },
    };
  }

  private readDetails(locale: Locale): LegalDetails {
    const { not_configured } = LEGAL_MESSAGES[locale];
    const read = (key: string) => this.config.get<string>(key)?.trim() || null;
    const shown = (key: string) => read(key) ?? not_configured(key);
    const email = read('LEGAL_CONTACT_EMAIL');
    return {
      appName: this.origins.appName,
      siteHost: this.origins.site.host,
      publisher: shown('LEGAL_PUBLISHER'),
      contact: shown('LEGAL_CONTACT_EMAIL'),
      contactUrl: email && `mailto:${email}`,
      host: shown('LEGAL_HOST'),
      networkProvider: read('LEGAL_NETWORK_PROVIDER'),
      tracksErrors: this.tracker.enabled,
      cvImportModel: CLOUDFLARE_AI_KEYS.every(read)
        ? read('CLOUDFLARE_AI_MODEL')
        : null,
    };
  }
}
