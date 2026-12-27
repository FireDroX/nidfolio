import { getFeedback, type FeedbackStatus } from '#api/admin'
import { useAdminList } from '#hooks/useAdminList'

export function useFeedback(status: FeedbackStatus | undefined, page: number) {
  return useAdminList(getFeedback, status, page)
}
