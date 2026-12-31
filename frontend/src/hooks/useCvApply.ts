import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { asApiError, type ApiError } from '#api/client'
import { applyCvImport, type CvProposal, type CvSection } from '#api/cv-imports'
import { addressProblem } from '#components/projects/project-draft'
import { useUnsavedChanges } from '#hooks/useUnsavedChanges'
import { apiErrorText } from '#lib/api-error-text'
import { hasInput, NO_CHOICE, toImportChoices, type CvChoices } from '#lib/cv-review'
import { texts } from '../texts'

interface Options {
  proposal: CvProposal
  expiresAt: string
  confirm: boolean
  onApplied: () => void
  onGone: () => void
}

const ALERT = 'alert'
const BUTTON = 'apply'

function refusalText(error: ApiError) {
  const labels = texts.cvImport.review
  if (error.kind === 'network' || error.kind === 'server') {
    return `${apiErrorText(error)} ${labels.retrySafe}`
  }
  let reason = apiErrorText(error)
  if (error.status === 409) {
    reason = labels.projectLimit
  } else if (error.field === 'links') {
    reason = labels.linkLimit
  }
  return `${reason} ${labels.unchanged}`
}

export function useCvApply({ proposal, expiresAt, confirm, onApplied, onGone }: Options) {
  const [choices, setChoices] = useState<CvChoices>(NO_CHOICE)
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({})
  const [failure, setFailure] = useState<string>()
  const [confirming, setConfirming] = useState(false)
  const [applying, setApplying] = useState(false)
  const sending = useRef(false)
  const targets = useRef(new Map<string, HTMLElement>())
  const pendingFocus = useRef<string | null>(null)
  const dialogMounted = useRef(false)
  const request = toImportChoices(proposal, expiresAt, choices)
  useUnsavedChanges(hasInput(choices))

  const field = (key: string) => (element: HTMLElement | null) => {
    if (!element) {
      return
    }
    targets.current.set(key, element)
    return () => {
      targets.current.delete(key)
    }
  }

  const takeFocus = useCallback(() => {
    if (pendingFocus.current !== null) {
      targets.current.get(pendingFocus.current)?.focus()
      pendingFocus.current = null
    }
  }, [])

  useEffect(() => {
    if (!dialogMounted.current) {
      takeFocus()
    }
  }, [errors, failure, takeFocus])

  const edit = (change: (previous: CvChoices) => CvChoices, key?: string) => {
    setChoices(change)
    setFailure(undefined)
    if (key) {
      setErrors((previous) => ({ ...previous, [key]: undefined }))
    }
  }

  const replace = (section: CvSection, value: boolean) =>
    edit((previous) => ({ ...previous, replace: { ...previous.replace, [section]: value } }))

  const toggle = (list: 'links' | 'projects', index: number) =>
    edit(
      (previous) => ({
        ...previous,
        [list]: previous[list].includes(index)
          ? previous[list].filter((chosen) => chosen !== index)
          : [...previous[list], index],
      }),
      list === 'projects' ? `projects.${index}.demoUrl` : undefined,
    )

  const type = (input: 'addresses' | 'places', index: number, value: string) =>
    edit(
      (previous) => ({ ...previous, [input]: { ...previous[input], [index]: value } }),
      input === 'places' ? `path.${index}.place` : `projects.${index}.demoUrl`,
    )

  const fail = (message: string) => {
    pendingFocus.current = ALERT
    setFailure(message)
  }

  const refuseFields = (refused: [string, string][]) => {
    pendingFocus.current = refused[0][0]
    setErrors(Object.fromEntries(refused))
  }

  const send = async () => {
    if (sending.current) {
      return
    }
    sending.current = true
    setApplying(true)
    setFailure(undefined)
    setErrors({})
    try {
      await applyCvImport(request)
      onApplied()
      return
    } catch (caught) {
      const error = asApiError(caught)
      if (error.code === 'cv_proposal_not_found') {
        onGone()
        return
      }
      if (error.field && targets.current.has(error.field)) {
        refuseFields([
          [error.field, `${texts.form.refused} ${texts.cvImport.review.unchanged}`],
        ])
      } else {
        fail(refusalText(error))
      }
      setConfirming(false)
    }
    sending.current = false
    setApplying(false)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (sending.current) {
      return
    }
    if (!request.replace && !request.links && !request.projects) {
      fail(texts.cvImport.review.chooseFirst)
      return
    }
    const refused = (request.projects ?? []).flatMap(({ index, demoUrl }) => {
      const problem = demoUrl === undefined ? undefined : addressProblem(demoUrl, true)
      return problem ? [[`projects.${index}.demoUrl`, problem] as [string, string]] : []
    })
    if (refused.length > 0) {
      refuseFields(refused)
    } else if (confirm) {
      dialogMounted.current = true
      setConfirming(true)
    } else {
      void send()
    }
  }

  const cancel = () => {
    if (!sending.current) {
      setConfirming(false)
    }
  }

  const focusAfterDialog = (event: Event) => {
    event.preventDefault()
    dialogMounted.current = false
    pendingFocus.current ??= BUTTON
    takeFocus()
  }

  return {
    choices,
    request,
    errors,
    failure,
    confirming,
    applying,
    replace,
    toggle,
    type,
    submit,
    send,
    cancel,
    focusAfterDialog,
    field,
    alertTarget: field(ALERT),
    buttonTarget: field(BUTTON),
  }
}
