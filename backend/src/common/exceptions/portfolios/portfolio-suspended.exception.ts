import { ForbiddenException } from '@nestjs/common';

export class PortfolioSuspendedException extends ForbiddenException {
  constructor() {
    super({ error: 'This portfolio is suspended' });
  }
}
