import { useEffect } from 'react'
import { APP_NAME } from '../config'
import { texts } from '../texts'

export function usePageTitle(page: string) {
  useEffect(() => {
    document.title = texts.pageTitle(page, APP_NAME)
  }, [page])
}
