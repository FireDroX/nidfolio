import { SetMetadata } from '@nestjs/common';

export const SIGN_IN_RATE_LIMIT = 'signIn';

export const SignInRateLimit = () => SetMetadata(SIGN_IN_RATE_LIMIT, true);
