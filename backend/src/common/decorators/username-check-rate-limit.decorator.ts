import { SetMetadata } from '@nestjs/common';

export const USERNAME_CHECK_RATE_LIMIT = 'usernameCheck';

export const UsernameCheckRateLimit = () =>
  SetMetadata(USERNAME_CHECK_RATE_LIMIT, true);
