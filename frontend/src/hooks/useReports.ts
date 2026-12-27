import { getReports, type ReportStatus } from '#api/admin'
import { useAdminList } from '#hooks/useAdminList'

export function useReports(status: ReportStatus | undefined, page: number) {
  return useAdminList(getReports, status, page)
}
