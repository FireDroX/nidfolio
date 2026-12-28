export class DuplicateAccountException extends Error {
  constructor() {
    super('An account already uses this identity or e-mail');
    this.name = 'DuplicateAccountException';
  }
}
