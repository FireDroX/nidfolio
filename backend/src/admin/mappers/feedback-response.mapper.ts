import type { AuthoredFeedback } from '../../feedback/persistence/feedback.repository.js';
import type { FeedbackResponseDto } from '../dto/feedback-response.dto.js';

export function toFeedbackResponse({
  id,
  page,
  message,
  browser,
  system,
  createdAt,
  resolvedAt,
  author,
}: AuthoredFeedback): FeedbackResponseDto {
  return {
    id,
    page,
    message,
    browser,
    system,
    status: resolvedAt === null ? 'open' : 'resolved',
    createdAt: createdAt.toISOString(),
    resolvedAt: resolvedAt?.toISOString() ?? null,
    author,
  };
}
