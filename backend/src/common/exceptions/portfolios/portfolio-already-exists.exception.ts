import { ConflictException } from '@nestjs/common';

export class PortfolioAlreadyExistsException extends ConflictException {
  constructor() {
    super('This account already has a portfolio');
  }
}
