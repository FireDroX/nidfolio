import { Inject, Injectable } from '@nestjs/common';
import { FeedbackNotFoundException } from '../../common/exceptions/feedback/feedback-not-found.exception.js';
import { cleanText } from '../../portfolios/clean-text.js';
import type { CreateFeedbackDto } from '../dto/create-feedback.dto.js';
import type {
  FeedbackMessage,
  FeedbackStatus,
} from '../entities/feedback-message.entity.js';
import type {
  AuthoredFeedback,
  FeedbackRepository,
} from '../persistence/feedback.repository.js';

export const FEEDBACK_PAGE_SIZE = 20;

export interface FeedbackPage {
  items: AuthoredFeedback[];
  total: number;
  page: number;
  pageSize: number;
}

@Injectable()
export class FeedbackService {
  constructor(
    @Inject('FeedbackRepository')
    private readonly feedback: FeedbackRepository,
  ) {}

  submit(
    userId: number,
    { page, message, browser, system }: CreateFeedbackDto,
  ): Promise<void> {
    return this.feedback.record({
      userId,
      page,
      message: cleanText(message)!,
      browser: browser ?? null,
      system: system ?? null,
    });
  }

  async list({
    status,
    page,
  }: {
    status?: FeedbackStatus;
    page: number;
  }): Promise<FeedbackPage> {
    const pageSize = FEEDBACK_PAGE_SIZE;
    const [items, total] = await this.feedback.findPage({
      status,
      page,
      pageSize,
    });
    return { items, total, page, pageSize };
  }

  async resolve(id: number): Promise<AuthoredFeedback> {
    await this.feedback.resolveOpen(id, new Date());
    const found = await this.feedback.findById(id);
    if (found === null) {
      throw new FeedbackNotFoundException();
    }
    return found;
  }

  findOwn(userId: number): Promise<FeedbackMessage[]> {
    return this.feedback.findByUser(userId);
  }
}
