import { SignInException } from './sign-in.exception.js';

export class EmailTakenException extends SignInException {
  constructor() {
    super('email_taken');
  }
}
