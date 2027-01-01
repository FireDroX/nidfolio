export interface RateLimit {
  limit: number;
  windowMs: number;
  by: 'account' | 'address';
}

export type RateLimitName =
  | 'apiAccount'
  | 'apiAddress'
  | 'signIn'
  | 'usernameCheck'
  | 'accountDeletion'
  | 'projectUpload'
  | 'githubImport'
  | 'githubFolders'
  | 'imageUpload'
  | 'preview'
  | 'report'
  | 'feedback'
  | 'cvImport'
  | 'cvGeneration'
  | 'view'
  | 'projectFiles';

export type RateLimits = Record<RateLimitName, RateLimit>;

export type RateLimitedUsage = Exclude<
  RateLimitName,
  'apiAccount' | 'apiAddress'
>;

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export const RATE_LIMITS: RateLimits = {
  apiAccount: { limit: 300, windowMs: MINUTE_MS, by: 'account' },
  apiAddress: { limit: 300, windowMs: MINUTE_MS, by: 'address' },
  signIn: { limit: 60, windowMs: MINUTE_MS, by: 'address' },
  usernameCheck: { limit: 60, windowMs: MINUTE_MS, by: 'account' },
  accountDeletion: { limit: 5, windowMs: MINUTE_MS, by: 'account' },
  projectUpload: { limit: 10, windowMs: HOUR_MS, by: 'account' },
  githubImport: { limit: 30, windowMs: HOUR_MS, by: 'account' },
  githubFolders: { limit: 30, windowMs: MINUTE_MS, by: 'account' },
  imageUpload: { limit: 30, windowMs: HOUR_MS, by: 'account' },
  preview: { limit: 30, windowMs: MINUTE_MS, by: 'account' },
  report: { limit: 10, windowMs: HOUR_MS, by: 'address' },
  feedback: { limit: 10, windowMs: HOUR_MS, by: 'account' },
  cvImport: { limit: 30, windowMs: HOUR_MS, by: 'account' },
  cvGeneration: { limit: 30, windowMs: HOUR_MS, by: 'account' },
  view: { limit: 120, windowMs: MINUTE_MS, by: 'address' },
  projectFiles: { limit: 6000, windowMs: MINUTE_MS, by: 'address' },
};
