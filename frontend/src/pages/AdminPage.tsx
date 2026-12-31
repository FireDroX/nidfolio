import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useOutletContext, useSearchParams } from 'react-router'
import type { ReportStatus } from '#api/admin'
import type { Account } from '#api/auth'
import { AiUsageSection } from '#components/admin/AiUsageSection'
import { FeedbackSection } from '#components/admin/FeedbackSection'
import { MilestonesSection } from '#components/admin/MilestonesSection'
import { Pagination } from '#components/admin/Pagination'
import { ReportItem } from '#components/admin/ReportItem'
import type { ReportActions } from '#components/admin/report-actions'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { EmptyState } from '#components/EmptyState'
import { Field } from '#components/form/Field'
import { alertVariants } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { NativeSelect } from '#components/ui/native-select'
import { usePageTitle } from '#hooks/usePageTitle'
import { useReports } from '#hooks/useReports'
import { apiErrorText } from '#lib/api-error-text'
import { cn } from '#lib/utils'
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
  const milestonesHeading = useRef<HTMLHeadingElement>(null)

  if (admin && !wasAdmin) {
    setWasAdmin(true)
  }
  if (!admin) {
    return wasAdmin ? <Navigate to="/" replace /> : <NotFoundPage />
  }
  return (
    <>
      <ReportQueue />
      <FeedbackSection />
      <MilestonesSection heading={milestonesHeading} />
      <AiUsageSection previousHeading={milestonesHeading} />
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
      <h1 ref={heading} tabIndex={-1}>
        {labels.title}
      </h1>
      <p className="text-muted-foreground">{labels.intro}</p>
      <div className="md:max-w-80">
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
      </div>
      <p
        ref={noticeLine}
        role="status"
        tabIndex={-1}
        className={cn(alertVariants(), 'empty:sr-only')}
      >
        {notice?.message}
      </p>
      {error ? (
        <>
          <ApiErrorMessage error={error} />
          <Button
            variant="outline"
            className="self-start"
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
            <EmptyState>
              <p>{filter === 'open' ? labels.emptyOpen : labels.empty}</p>
            </EmptyState>
          ) : (
            <ul className="border-t">
              {data.items.map((report) => (
                <ReportItem key={report.id} report={report} actions={actions} />
              ))}
            </ul>
          )}
          <Pagination label={labels.pagination} page={page} pages={pages} onTurn={turnTo} />
        </>
      )}
    </div>
  )
}
