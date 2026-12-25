import { SetMetadata } from '@nestjs/common';

export const GITHUB_IMPORT_RATE_LIMIT = 'githubImport';

export const GithubImportRateLimit = () =>
  SetMetadata(GITHUB_IMPORT_RATE_LIMIT, true);
