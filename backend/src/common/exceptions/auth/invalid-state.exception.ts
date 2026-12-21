import { SignInException } from './sign-in.exception.js';

export class InvalidStateException extends SignInException {
  constructor() {
    super('invalid_state');
  }
}
