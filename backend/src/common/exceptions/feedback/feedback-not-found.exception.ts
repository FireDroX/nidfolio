import { NotFoundException } from '@nestjs/common';

export class FeedbackNotFoundException extends NotFoundException {
  constructor() {
    super('Feedback message not found');
  }
}
