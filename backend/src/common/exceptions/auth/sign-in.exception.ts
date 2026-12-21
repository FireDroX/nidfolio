export type SignInErrorCode =
  | 'invalid_state'
  | 'access_denied'
  | 'invalid_code'
  | 'github_unavailable'
  | 'email_unverified'
  | 'email_taken'
  | 'server_error';

export abstract class SignInException extends Error {
  constructor(readonly code: SignInErrorCode) {
    super(code);
    this.name = new.target.name;
  }
}
