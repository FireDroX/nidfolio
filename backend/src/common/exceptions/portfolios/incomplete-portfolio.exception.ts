import { ConflictException } from '@nestjs/common';

export type MissingToPublish = 'displayName' | 'headline';

export class IncompletePortfolioException extends ConflictException {
  constructor(missing: MissingToPublish[]) {
    super({ message: 'Portfolio is not ready to be published', missing });
  }
}
