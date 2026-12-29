import type { FeedbackStatus } from '../../feedback/entities/feedback-message.entity.js';

export class FeedbackResponseDto {
  id: number;
  page: string;
  message: string;
  browser: string | null;
  system: string | null;
  status: FeedbackStatus;
  createdAt: string;
  resolvedAt: string | null;
  author: { username: string | null; email: string };
}

export class FeedbackPageResponseDto {
  items: FeedbackResponseDto[];
  total: number;
  page: number;
  pageSize: number;
}
