import type { FeedbackStatus } from '../../feedback/entities/feedback-message.entity.js';

export class ListFeedbackQueryDto {
  status?: FeedbackStatus;
  page?: string;
}

export const LIST_FEEDBACK_QUERY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    status: { type: 'string', enum: ['open', 'resolved'] },
    page: { type: 'string', pattern: String.raw`^[1-9]\d{0,8}$` },
  },
};
