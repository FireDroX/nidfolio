import { ForbiddenException } from '@nestjs/common';

export class OwnPortfolioSuspensionException extends ForbiddenException {
  constructor() {
    super({ error: 'You cannot suspend your own portfolio' });
  }
}
