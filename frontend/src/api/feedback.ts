import { apiRequest } from './client'

export const FEEDBACK_MESSAGE_MAX = 1000

export function sendFeedback(feedback: { message: string; page: string }): Promise<void> {
  return apiRequest<void>('/api/feedback', { method: 'POST', body: feedback })
}
