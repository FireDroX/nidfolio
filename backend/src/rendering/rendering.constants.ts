export const LIQUID_LIMITS = {
  parseLimit: 1_000_000,
  renderLimit: 1_000,
  memoryLimit: 20_000_000,
} as const;

export const PAGE_CACHE_CONTROL = 'no-cache';

export const LEGAL_PAGES = ['legal', 'privacy', 'terms'] as const;

export const LEGAL_UPDATED_ON = {
  legal: '2026-12-25',
  privacy: '2026-12-29',
  terms: '2026-12-25',
} as const;

export const CV_IMPORT_UPDATED_ON = '2026-12-30';

export const SITEMAP_LIFETIME_MS = 60 * 60 * 1000;

export const SITEMAP_BATCH = 200;

export const SITEMAP_FILE_ADDRESSES = 10_000;

export const SHARE_CACHE_BYTES = 32 * 1024 * 1024;

export const SHARE_PICTURE_TIMEOUT_MS = 10_000;

export const VERSIONED_ASSET_CACHE_CONTROL =
  'public, max-age=31536000, immutable';

export const ASSET_CACHE_CONTROL = 'public, max-age=3600';
