import { NotFoundException } from '@nestjs/common';

export class PortfolioNotFoundException extends NotFoundException {
  constructor() {
    super('Portfolio not found');
  }
}
