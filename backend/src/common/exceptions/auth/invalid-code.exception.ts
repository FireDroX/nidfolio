import { SignInException } from './sign-in.exception.js';

export class InvalidCodeException extends SignInException {
  constructor() {
    super('invalid_code');
  }
}
