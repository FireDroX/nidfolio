import type { ConfigService } from '@nestjs/config';
import type { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { LegalContext, LegalPage } from '../interfaces/legal.interface.js';
import { LegalPagesService } from './legal-pages.service.js';
import type { LiquidRendererService } from './liquid-renderer.service.js';

const dates = vi.hoisted(() => ({
  legal: '2030-01-01',
  privacy: '',
  terms: '2030-02-01',
}));

vi.mock('../rendering.constants.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../rendering.constants.js')>()),
  LEGAL_UPDATED_ON: dates,
  CV_IMPORT_UPDATED_ON: '2030-06-01',
}));

const ORIGINS: Origins = {
  appName: 'Product',
  isProduction: false,
  app: new URL('https://app.example.org'),
  site: new URL('https://example.org'),
  projects: new URL('https://projects.example.org'),
};

const CV_IMPORT = {
  CLOUDFLARE_ACCOUNT_ID: 'account',
  CLOUDFLARE_AI_TOKEN: 'token',
  CLOUDFLARE_AI_MODEL: 'model',
};

async function updatedOn(
  page: LegalPage,
  settings: Record<string, string>,
): Promise<string> {
  const renderLegal = vi.fn<(context: LegalContext) => Promise<string>>();
  const service = new LegalPagesService(
    ORIGINS,
    { get: (key: string) => settings[key] } as unknown as ConfigService,
    { renderLegal } as unknown as LiquidRendererService,
    { enabled: false } as ErrorTrackerService,
  );
  await service.render(page, 'en', null);
  return renderLegal.mock.calls[0][0].updated_on;
}

describe('LegalPagesService', () => {
  beforeEach(() => {
    dates.privacy = '2030-03-01';
  });

  it('dates the privacy page from the CV import change when it is the latest and CV import is configured', async () => {
    expect(await updatedOn('privacy', CV_IMPORT)).toBe('2030-06-01');
  });

  it('keeps the date of the privacy page when CV import is not configured', async () => {
    expect(await updatedOn('privacy', {})).toBe('2030-03-01');
  });

  it.each(['terms', 'legal'] as const)(
    'keeps the date of the %s page when CV import is configured',
    async (page) => {
      expect(await updatedOn(page, CV_IMPORT)).toBe(dates[page]);
    },
  );

  it('keeps the date of the privacy page when it is later than the CV import change', async () => {
    dates.privacy = '2030-09-01';
    expect(await updatedOn('privacy', CV_IMPORT)).toBe('2030-09-01');
  });
});
