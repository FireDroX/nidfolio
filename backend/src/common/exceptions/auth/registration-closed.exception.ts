import { SignInException } from './sign-in.exception.js';

export class RegistrationClosedException extends SignInException {
  constructor() {
    super('registration_closed');
  }
}
