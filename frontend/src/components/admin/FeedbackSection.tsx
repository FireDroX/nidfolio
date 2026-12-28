import { useEffect, useId, useRef, useState } from 'react'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { EmptyState } from '#components/EmptyState'
import { Field } from '#components/form/Field'
import { alertVariants } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { NativeSelect } from '#components/ui/native-select'
import { useFeedback } from '#hooks/useFeedback'
import { apiErrorText } from '#lib/api-error-text'
import { cn } from '#lib/utils'
import { useSession } from '#session/useSession'
import { texts } from '../../texts'
import { FeedbackItem, type FeedbackActions } from './FeedbackItem'
import { Pagination } from './Pagination'

const FILTERS = ['open', 'resolved', 'all'] as const

type Filter = (typeof FILTERS)[number]

export function FeedbackSection() {
  const [filter, setFilter] = useState<Filter>('open')
  const [page, setPage] = useState(1)
  const { data, error, withdrawn, reload, retry, patch } = useFeedback(
    filter === 'all' ? undefined : filter,
    page,
  )
  const [notice, setNotice] = useState<{ message: string }>()
  const heading = useRef<HTMLHeadingElement>(null)
  const noticeLine = useRef<HTMLParagraphElement>(null)
  const headingId = useId()
  const { recheck } = useSession()
  const labels = texts.admin.feedback
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  const beyond = data !== undefined && page > pages

  if (beyond) {
    setPage(pages)
  }

  useEffect(() => {
    if (withdrawn) {
      recheck()
    }
  }, [withdrawn, recheck])

  useEffect(() => {
    if (notice) {
      noticeLine.current?.focus()
    }
  }, [notice])

  const show = (nextFilter: Filter, nextPage: number) => {
    setNotice(undefined)
    setFilter(nextFilter)
    setPage(nextPage)
  }

  const turnTo = (nextPage: number) => {
    heading.current?.focus()
    show(filter, nextPage)
  }

  const actions: FeedbackActions = {
    start: () => setNotice(undefined),
    done: (saved) => {
      patch((other) => (other.id === saved.id ? saved : other))
      setNotice({ message: labels.done })
      void reload()
    },
    gone: async () => {
      const failure = await reload()
      setNotice({
        message: failure ? `${texts.admin.reloadFailed} ${apiErrorText(failure)}` : labels.gone,
      })
    },
  }

  return (
    <section
      aria-labelledby={headingId}
      className="mt-9 flex max-w-3xl min-w-0 flex-col gap-3 border-t pt-5"
    >
      <h2 ref={heading} id={headingId} tabIndex={-1}>
        {labels.heading}
      </h2>
      <div className="md:max-w-80">
        <Field label={labels.filter}>
          {(control) => (
            <NativeSelect
              {...control}
              value={filter}
              onChange={(event) => show(event.target.value as Filter, 1)}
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
            type="button"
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
              {data.items.map((feedback) => (
                <FeedbackItem key={feedback.id} feedback={feedback} actions={actions} />
              ))}
            </ul>
          )}
          <Pagination label={labels.pagination} page={page} pages={pages} onTurn={turnTo} />
        </>
      )}
    </section>
  )
}
