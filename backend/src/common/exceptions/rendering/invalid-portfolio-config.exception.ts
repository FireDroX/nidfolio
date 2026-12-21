export class InvalidPortfolioConfigException extends Error {
  constructor(details: string) {
    super(`Invalid portfolio settings: ${details}`);
    this.name = 'InvalidPortfolioConfigException';
  }
}
