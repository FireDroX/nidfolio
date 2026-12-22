import { SetMetadata } from '@nestjs/common';

export const ACCOUNT_DELETION_RATE_LIMIT = 'accountDeletion';

export const AccountDeletionRateLimit = () =>
  SetMetadata(ACCOUNT_DELETION_RATE_LIMIT, true);
