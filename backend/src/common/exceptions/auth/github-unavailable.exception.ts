import { SignInException } from './sign-in.exception.js';

export class GithubUnavailableException extends SignInException {
  constructor() {
    super('github_unavailable');
  }
}
