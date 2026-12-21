export class PortfolioNotFoundException extends Error {
  constructor() {
    super('Portfolio not found');
    this.name = 'PortfolioNotFoundException';
  }
}
