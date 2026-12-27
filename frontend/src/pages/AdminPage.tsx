import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useOutletContext, useSearchParams } from 'react-router'
import type { ReportStatus } from '#api/admin'
import type { Account } from '#api/auth'
import { MilestonesSection } from '#components/admin/MilestonesSection'
import { ReportItem } from '#components/admin/ReportItem'
import type { ReportActions } from '#components/admin/report-actions'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { Field } from '#components/form/Field'
import { Button } from '#components/ui/button'
import { NativeSelect } from '#components/ui/native-select'
import { usePageTitle } from '#hooks/usePageTitle'
import { useReports } from '#hooks/useReports'
import { apiErrorText } from '#lib/api-error-text'
import { useSession } from '#session/useSession'
import { NotFoundPage } from '#pages/NotFoundPage'
import { texts } from '../texts'

const FILTERS = ['open', 'actioned', 'dismissed', 'all'] as const

type Filter = (typeof FILTERS)[number]

function readFilter(value: string | null): Filter {
  return FILTERS.find((filter) => filter === value) ?? 'open'
}

function readPage(value: string | null) {
  return value && /^[1-9]\d{0,8}$/.test(value) ? Number(value) : 1
}

function address(filter: Filter, page: number) {
  const params = new URLSearchParams()
  if (filter !== 'open') {
    params.set('status', filter)
  }
  if (page > 1) {
    params.set('page', String(page))
  }
  return params
}

export function AdminPage() {
  const account = useOutletContext<Account>()
  const admin = account.role === 'admin'
  const [wasAdmin, setWasAdmin] = useState(admin)

  if (admin && !wasAdmin) {
    setWasAdmin(true)
  }
  if (!admin) {
    return wasAdmin ? <Navigate to="/" replace /> : <NotFoundPage />
  }
  return (
    <>
      <ReportQueue />
      <MilestonesSection />
    </>
  )
}

function ReportQueue() {
  const [searchParams, setSearchParams] = useSearchParams()
  const filter = readFilter(searchParams.get('status'))
  const page = readPage(searchParams.get('page'))
  const status: ReportStatus | undefined = filter === 'all' ? undefined : filter
  const { data, error, withdrawn, reload, retry, patch } = useReports(status, page)
  const [notice, setNotice] = useState<{ message: string }>()
  const view = `${filter}:${page}`
  const [noticeView, setNoticeView] = useState(view)
  const moved = (useLocation().state as { moved?: boolean } | null)?.moved
  const heading = useRef<HTMLHeadingElement>(null)
  const noticeLine = useRef<HTMLParagraphElement>(null)
  const { recheck } = useSession()
  const navigate = useNavigate()
  const labels = texts.admin
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  const beyond = data !== undefined && page > pages
  usePageTitle(labels.title)

  if (noticeView !== view) {
    setNoticeView(view)
    if (!moved) {
      setNotice(undefined)
    }
  }

  useEffect(() => {
    if (withdrawn) {
      recheck()
      navigate('/', { replace: true })
    }
  }, [withdrawn, recheck, navigate])

  useEffect(() => {
    if (beyond) {
      setSearchParams(address(filter, pages), { replace: true, state: { moved: true } })
    }
  }, [beyond, filter, pages, setSearchParams])

  useEffect(() => {
    if (notice) {
      noticeLine.current?.focus()
    }
  }, [notice])

  const show = (nextFilter: Filter, nextPage: number) => {
    setSearchParams(address(nextFilter, nextPage))
  }

  const turnTo = (nextPage: number) => {
    heading.current?.focus()
    show(filter, nextPage)
  }

  const actions: ReportActions = {
    start: () => setNotice(undefined),
    done: (update, message) => {
      patch(update)
      setNotice({ message })
      void reload()
    },
    gone: async (message) => {
      const failure = await reload()
      setNotice({
        message: failure ? `${labels.reloadFailed} ${apiErrorText(failure)}` : message,
      })
    },
    focusNotice: () => noticeLine.current?.focus(),
  }

  return (
    <div className="flex max-w-3xl min-w-0 flex-col gap-4">
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold">
        {labels.title}
      </h1>
      <p className="text-muted-foreground">{labels.intro}</p>
      <Field label={labels.filter}>
        {(control) => (
          <NativeSelect
            {...control}
            value={filter}
            onChange={(event) => show(readFilter(event.target.value), 1)}
          >
            {FILTERS.map((value) => (
              <option key={value} value={value}>
                {labels.filters[value]}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <p
        ref={noticeLine}
        role="status"
        tabIndex={-1}
        className="rounded-lg border bg-muted p-3 text-sm wrap-anywhere empty:sr-only"
      >
        {notice?.message}
      </p>
      {error ? (
        <>
          <ApiErrorMessage error={error} />
          <Button
            variant="outline"
            className="h-10 self-start"
            onClick={() => {
              heading.current?.focus()
              retry()
            }}
          >
            {texts.common.retry}
          </Button>
        </>
      ) : !data || beyond ? (
        <p role="status" className="text-muted-foreground">
          {labels.loading}
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{labels.total(data.total)}</p>
          {data.items.length === 0 ? (
            <p>{filter === 'open' ? labels.emptyOpen : labels.empty}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {data.items.map((report) => (
                <ReportItem key={report.id} report={report} actions={actions} />
              ))}
            </ul>
          )}
          {pages > 1 && (
            <nav aria-label={labels.pagination} className="flex flex-wrap items-center gap-3">
              <Button
                variant="outline"
                className="h-10"
                disabled={page === 1}
                onClick={() => turnTo(page - 1)}
              >
                {labels.previous}
              </Button>
              <span className="text-sm">{labels.page(page, pages)}</span>
              <Button
                variant="outline"
                className="h-10"
                disabled={page === pages}
                onClick={() => turnTo(page + 1)}
              >
                {labels.next}
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  )
}
