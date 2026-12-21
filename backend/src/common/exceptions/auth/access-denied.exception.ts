import { SignInException } from './sign-in.exception.js';

export class AccessDeniedException extends SignInException {
  constructor() {
    super('access_denied');
  }
}
