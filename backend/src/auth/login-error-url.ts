import type { SignInErrorCode } from '../common/exceptions/auth/sign-in.exception.js';

export function loginErrorUrl(appOrigin: URL, code: SignInErrorCode): string {
  const url = new URL('/login', appOrigin);
  url.searchParams.set('error', code);
  return url.href;
}
