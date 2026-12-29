import type { FeedbackClient } from '#lib/feedback-client'
import { apiRequest } from './client'

export const FEEDBACK_MESSAGE_MAX = 1000

export function sendFeedback(
  feedback: { message: string; page: string } & FeedbackClient,
): Promise<void> {
  return apiRequest<void>('/api/feedback', { method: 'POST', body: feedback })
}
