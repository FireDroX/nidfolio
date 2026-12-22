import { apiDownload, apiRequest, type Download, type DownloadOptions } from './client'

export function exportAccount(options: DownloadOptions): Promise<Download> {
  return apiDownload('/api/account/export', options)
}

export function deleteAccount(confirmation: string): Promise<void> {
  return apiRequest<void>('/api/account', { method: 'DELETE', body: { confirmation } })
}
