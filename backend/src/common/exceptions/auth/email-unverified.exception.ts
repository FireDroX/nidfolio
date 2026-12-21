import { SignInException } from './sign-in.exception.js';

export class EmailUnverifiedException extends SignInException {
  constructor() {
    super('email_unverified');
  }
}
