import { SetMetadata } from '@nestjs/common';

export const GITHUB_FOLDERS_RATE_LIMIT = 'githubFolders';

export const GithubFoldersRateLimit = () =>
  SetMetadata(GITHUB_FOLDERS_RATE_LIMIT, true);
