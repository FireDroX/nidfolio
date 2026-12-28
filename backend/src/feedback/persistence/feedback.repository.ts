import type {
  FeedbackMessage,
  FeedbackStatus,
} from '../entities/feedback-message.entity.js';

export interface NewFeedback {
  userId: number;
  page: string;
  message: string;
}

export interface FeedbackQuery {
  status?: FeedbackStatus;
  page: number;
  pageSize: number;
}

export type AuthoredFeedback = Pick<
  FeedbackMessage,
  'id' | 'page' | 'message' | 'createdAt' | 'resolvedAt'
> & { author: { username: string | null; email: string } };

export interface FeedbackRepository {
  record(feedback: NewFeedback): Promise<void>;
  findPage(query: FeedbackQuery): Promise<[AuthoredFeedback[], number]>;
  findById(id: number): Promise<AuthoredFeedback | null>;
  findByUser(userId: number): Promise<FeedbackMessage[]>;
  resolveOpen(id: number, resolvedAt: Date): Promise<void>;
}
