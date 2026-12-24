export const LIQUID_LIMITS = {
  parseLimit: 1_000_000,
  renderLimit: 1_000,
  memoryLimit: 20_000_000,
} as const;

export const PAGE_CACHE_CONTROL = 'no-cache';

export const SHARE_CACHE_BYTES = 32 * 1024 * 1024;

export const SHARE_PICTURE_TIMEOUT_MS = 10_000;

export const VERSIONED_ASSET_CACHE_CONTROL =
  'public, max-age=31536000, immutable';

export const ASSET_CACHE_CONTROL = 'public, max-age=3600';
