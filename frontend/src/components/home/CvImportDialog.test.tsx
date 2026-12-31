import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { APP_NAME } from '../../config'
import {
  account,
  deferred,
  offline,
  PORTFOLIO,
  status,
  stubApi,
  writes,
  type Reply,
} from '../../test/api'
import { renderApp } from '../../test/app'
import { stubXhr } from '../../test/xhr'
import { texts } from '../../texts'

const ME = 'GET /api/auth/me'
const PORTFOLIO_CALL = 'GET /api/portfolio'
const AVAILABILITY = 'GET /api/cv-imports'
const PROPOSAL = 'GET /api/cv-imports/proposal'
const PREVIOUS = 'GET /api/cv-imports/previous-version'
const IMPORT = 'POST /api/cv-imports'
const REFRESH = 'POST /api/auth/refresh'
const PUBLISH = 'PUT /api/portfolio/publication'
const MODEL = '@cf/google/gemma-4-26b-a4b-it'
const EXPIRES_AT = '2026-12-31T10:00:00.000Z'
const MEGABYTE = 1024 * 1024

const { cvImport: labels, home, collection, common, apiErrors } = texts
const { bundle } = texts.projects
const { refusals } = labels

const available: Reply = () => Response.json({ available: true, model: MODEL })

const portfolioWith =
  (changes: object): Reply =>
  () =>
    Response.json({ ...PORTFOLIO, ...changes })

const pdf = (name = 'cv.pdf', content = '%PDF-1.7 data') =>
  new File([content], name, { type: 'application/pdf' })

async function open(replies: Record<string, Reply> = {}) {
  const api = stubApi({ [ME]: account, [AVAILABILITY]: available, ...replies })
  const uploads = stubXhr(api.calls)
  renderApp('/')
  const trigger = await screen.findByRole('button', { name: labels.open })
  return { ...api, uploads, trigger, user: userEvent.setup({ applyAccept: false }) }
}

async function openDialog(replies: Record<string, Reply> = {}) {
  const page = await open(replies)
  await page.user.click(page.trigger)
  return page
}

type Page = Awaited<ReturnType<typeof open>>

const dialog = () => within(screen.getByRole('alertdialog'))
const fileInput = () => dialog().getByLabelText<HTMLInputElement>(labels.field)
const consentBox = () =>
  dialog().getByRole<HTMLInputElement>('checkbox', { name: labels.consent(MODEL) })
const sendButton = () => dialog().getByRole('button', { name: labels.send })
const stopButton = () => dialog().getByRole('button', { name: bundle.cancel })
const closeButton = () => dialog().getByRole('button', { name: collection.cancel })
const chosenLine = (file: File) => bundle.chosen(file.name, `${file.size} o`)
const pending: Reply = () => Response.json({ proposal: {}, expiresAt: EXPIRES_AT })
const revertible: Reply = () =>
  Response.json({
    previousVersion: { appliedAt: EXPIRES_AT, expiresAt: EXPIRES_AT, modified: false },
  })

async function choose(user: Page['user'], file = pdf()) {
  await user.upload(fileInput(), file)
  await dialog().findByText(chosenLine(file))
}

async function start(page: Page, file = pdf()) {
  await choose(page.user, file)
  await page.user.click(consentBox())
  await page.user.click(sendButton())
  await waitFor(() => expect(page.uploads).toHaveLength(1))
}

async function failure() {
  return (await dialog().findByRole('alert')).textContent
}

const withUnchanged = (message: string) => `${message} ${labels.unchanged}`

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('CV import on the home page', () => {
  it.each([
    ['the import is not configured', { available: false, model: null }],
    ['no model is named', { available: true, model: null }],
  ])('has no button when %s', async (_, body) => {
    const reads: Promise<unknown>[] = []
    const reply: Reply = () => {
      const response = Response.json(body)
      const json = response.json.bind(response)
      response.json = () => {
        const read = json()
        reads.push(read)
        return read
      }
      return response
    }
    stubApi({ [ME]: account, [AVAILABILITY]: reply })
    renderApp('/')

    await waitFor(() => expect(reads.length).toBeGreaterThan(0))
    await act(() => Promise.all(reads))

    expect(screen.queryByRole('button', { name: labels.open })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: labels.heading })).not.toBeInTheDocument()
  })

  it.each([
    ['is still awaited', deferred().reply],
    ['fails', status(500)],
    ['cannot be reached', offline],
    ['is unknown', status(404)],
  ])('has no button, and no error, when the availability %s', async (_, reply) => {
    const { calls } = stubApi({ [ME]: account, [AVAILABILITY]: reply })
    renderApp('/')

    await screen.findByRole('list', { name: home.stepsLabel })
    await waitFor(() => expect(calls).toContain(AVAILABILITY))

    expect(screen.queryByRole('button', { name: labels.open })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('has no button on a suspended portfolio', async () => {
    const { calls } = stubApi({
      [ME]: account,
      [PORTFOLIO_CALL]: portfolioWith({ status: 'suspended' }),
      [AVAILABILITY]: available,
    })
    renderApp('/')

    await screen.findByRole('heading', { level: 2, name: home.suspended.heading })

    expect(screen.queryByRole('button', { name: labels.open })).not.toBeInTheDocument()
    expect(calls).not.toContain(AVAILABILITY)
    expect(calls).not.toContain(PROPOSAL)
  })

  it.each(['draft', 'published'])(
    'offers the import on a %s portfolio, without adding a second main action',
    async (state) => {
      const { trigger } = await open({ [PORTFOLIO_CALL]: portfolioWith({ status: state }) })
      await screen.findByRole('main')

      expect(screen.getByRole('heading', { level: 2, name: labels.heading })).toBeInTheDocument()
      expect(trigger).toHaveAttribute('data-variant', 'outline')
      await waitFor(() =>
        expect(screen.getByRole('main').querySelectorAll('[data-variant="mark"]')).toHaveLength(1),
      )
    },
  )

  it.each([
    ['a waiting proposal', { [PROPOSAL]: pending }, labels.compare],
    [
      'a proposal and a previous version',
      { [PROPOSAL]: pending, [PREVIOUS]: revertible },
      labels.compare,
    ],
    ['a previous version alone', { [PREVIOUS]: revertible }, labels.revert],
  ])('leads to the comparison screen for %s, import off', async (_, replies, name) => {
    stubApi({ [ME]: account, ...replies })
    renderApp('/')

    const link = await screen.findByRole('link', { name })

    expect(link).toHaveAttribute('href', '/cv-import')
    expect(screen.getByRole('heading', { level: 2, name: labels.heading })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: labels.open })).not.toBeInTheDocument()
    expect(screen.queryByText(labels.intro)).not.toBeInTheDocument()
    expect(Boolean(screen.queryByText(labels.pendingUntil, { exact: false }))).toBe(
      name === labels.compare,
    )
  })

  it('says nothing of an expired proposal or of a failed reading', async () => {
    const { calls } = stubApi({
      [ME]: account,
      [AVAILABILITY]: available,
      [PROPOSAL]: () => Response.json({ proposal: null, expiresAt: EXPIRES_AT }),
      [PREVIOUS]: status(500),
    })
    renderApp('/')

    await screen.findByRole('button', { name: labels.open })
    await waitFor(() => expect(calls).toContain(PREVIOUS))

    expect(screen.queryByRole('link', { name: labels.compare })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: labels.revert })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps the same section when the portfolio gets published', async () => {
    const headline = { headline: { fr: 'Étudiante à Lyon, je cherche un stage.' } }
    const { trigger, user } = await open({
      [PORTFOLIO_CALL]: portfolioWith(headline),
      [PUBLISH]: portfolioWith({ ...headline, status: 'published' }),
    })

    await user.click(await screen.findByRole('button', { name: home.publishNow }))
    await screen.findByRole('heading', { level: 2, name: home.online.heading })

    expect(screen.getByRole('button', { name: labels.open })).toBe(trigger)
  })
})

describe('CV import dialog', () => {
  it('names Cloudflare Workers AI and the model before anything is sent', async () => {
    const { calls } = await openDialog()

    expect(consentBox()).not.toBeChecked()
    expect(consentBox().closest('label')).toHaveTextContent('Cloudflare Workers AI')
    expect(consentBox().closest('label')).toHaveTextContent(MODEL)
    expect(consentBox()).toHaveAccessibleDescription(labels.sentData)
    expect(dialog().getByText(labels.wait)).toBeInTheDocument()
    expect(
      dialog().getByRole('link', { name: texts.legal.newTab(labels.privacy) }),
    ).toHaveAttribute('href', 'https://sites.example.test/privacy?lang=fr')
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(labels.description)
    expect(fileInput()).toHaveFocus()
    expect(fileInput()).toHaveAccessibleDescription(labels.hint('5 Mo'))
    expect(writes(calls)).toEqual([])
  })

  it('asks for a file and for the consent, and sends nothing', async () => {
    const { calls, user } = await openDialog()

    await user.click(sendButton())

    expect(fileInput()).toHaveFocus()
    expect(fileInput()).toHaveAttribute('aria-invalid', 'true')
    expect(fileInput()).toHaveAccessibleDescription(expect.stringContaining(labels.missingFile))
    expect(consentBox()).toHaveAttribute('aria-invalid', 'true')
    expect(consentBox()).toHaveAccessibleDescription(
      expect.stringContaining(labels.consentRequired),
    )
    expect(writes(calls)).toEqual([])
  })

  it('sends nothing without the consent', async () => {
    const { calls, user } = await openDialog()
    await choose(user)

    await user.click(sendButton())

    expect(consentBox()).toHaveFocus()
    expect(dialog().getByText(labels.consentRequired)).toBeInTheDocument()
    expect(fileInput()).toHaveAttribute('aria-invalid', 'false')
    expect(writes(calls)).toEqual([])

    await user.click(consentBox())
    expect(consentBox()).toHaveAttribute('aria-invalid', 'false')
    expect(dialog().queryByText(labels.consentRequired)).not.toBeInTheDocument()
  })

  it('sends nothing without a file', async () => {
    const { calls, user } = await openDialog()
    await user.click(consentBox())

    await user.click(sendButton())

    expect(fileInput()).toHaveFocus()
    expect(dialog().getByText(labels.missingFile)).toBeInTheDocument()
    expect(writes(calls)).toEqual([])
  })

  it.each([
    ['a file that is not a PDF', pdf('cv.pdf', 'hello'), labels.notPdf],
    ['an empty file', pdf('cv.pdf', ''), labels.empty],
    [
      'a file over 5 MB',
      pdf('cv.pdf', `%PDF-${'a'.repeat(5 * MEGABYTE)}`),
      refusals.cv_too_large(),
    ],
  ])('refuses %s before sending anything', async (_, file, message) => {
    const { calls, user } = await openDialog()

    await user.upload(fileInput(), file)

    await dialog().findByText(message)
    expect(fileInput()).toHaveAttribute('aria-invalid', 'true')
    expect(fileInput()).toHaveAccessibleDescription(expect.stringContaining(message))
    await user.click(consentBox())
    await user.click(sendButton())
    expect(fileInput()).toHaveFocus()
    expect(dialog().getByText(message)).toBeInTheDocument()
    expect(writes(calls)).toEqual([])
  })

  it('ignores the late check of a file chosen before', async () => {
    const { user } = await openDialog()
    const slow = pdf('slow.pdf')
    let answer!: (start: string) => void
    vi.spyOn(slow, 'slice').mockReturnValue({
      text: () => new Promise<string>((resolve) => (answer = resolve)),
    } as Blob)
    await user.upload(fileInput(), slow)

    await choose(user)
    await act(async () => answer('hello'))

    expect(dialog().getByText(chosenLine(pdf()))).toBeInTheDocument()
    expect(fileInput()).toHaveAttribute('aria-invalid', 'false')
  })

  it.each([
    ['passes', '%PDF-1.7', undefined],
    ['refuses the file', 'hello', labels.notPdf],
  ])('sends nothing while a new file is checked, until the check %s', async (_, start, problem) => {
    const { calls, uploads, user } = await openDialog()
    await choose(user)
    await user.click(consentBox())
    const next = pdf('next.pdf')
    let answer!: (start: string) => void
    const slice = vi.spyOn(next, 'slice').mockReturnValue({
      text: () => new Promise<string>((resolve) => (answer = resolve)),
    } as Blob)
    await user.upload(fileInput(), next)

    expect(dialog().queryByText(chosenLine(pdf()))).not.toBeInTheDocument()
    await user.click(sendButton())
    expect(uploads).toHaveLength(0)
    expect(writes(calls)).toEqual([])

    await act(async () => answer(start))
    slice.mockRestore()

    if (problem) {
      expect(fileInput()).toHaveAccessibleDescription(expect.stringContaining(problem))
      await user.click(sendButton())
      expect(writes(calls)).toEqual([])
    } else {
      expect(fileInput()).toHaveAttribute('aria-invalid', 'false')
      expect(dialog().queryByText(labels.missingFile)).not.toBeInTheDocument()
      expect(dialog().getByText(chosenLine(next))).toBeInTheDocument()
      await user.click(sendButton())
      await waitFor(() => expect(uploads).toHaveLength(1))
      expect(uploads[0].form!.get('file')).toBe(next)
    }
  })

  it('lets the same file be picked again, keeping the chosen one', async () => {
    const { user } = await openDialog()
    await choose(user)

    await user.click(fileInput())

    expect(fileInput().files).toHaveLength(0)
    expect(dialog().getByText(chosenLine(pdf()))).toBeInTheDocument()
  })

  it('sends the consent then the file, announces the wait and confirms', async () => {
    const page = await openDialog()
    const file = pdf()

    await start(page, file)

    const [upload] = page.uploads
    expect([upload.method, upload.path]).toEqual(['POST', '/api/cv-imports'])
    expect([...upload.form!.keys()]).toEqual(['consent', 'file'])
    expect(upload.form!.get('consent')).toBe('true')
    expect(upload.form!.get('file')).toBe(file)

    upload.progress(5, 10)
    expect(dialog().getByText(bundle.sending)).toHaveAttribute('role', 'status')
    expect(dialog().getByRole('progressbar', { name: labels.upload.progress })).toHaveAttribute(
      'aria-valuenow',
      '50',
    )
    upload.sent()
    expect(dialog().getByText(labels.upload.checking)).toHaveAttribute('role', 'status')
    page.replies[PROPOSAL] = pending

    await upload.respond(201, { proposal: {}, expiresAt: EXPIRES_AT })

    expect(await dialog().findByText(labels.sent)).toHaveFocus()
    expect(dialog().getByRole('link', { name: labels.compare })).toHaveAttribute(
      'href',
      '/cv-import',
    )
    expect(await screen.findByText(labels.pendingUntil, { exact: false })).toBeInTheDocument()
    expect(dialog().queryByLabelText(labels.field)).not.toBeInTheDocument()
    expect(writes(page.calls)).toEqual([IMPORT])
    await page.user.click(dialog().getByRole('button', { name: labels.close }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(page.trigger).toHaveFocus()
  })

  it('works with the keyboard alone, giving the focus back to the button', async () => {
    const { trigger, uploads, user } = await open()

    trigger.focus()
    await user.keyboard('{Enter}')
    expect(fileInput()).toHaveFocus()
    await choose(user)
    await user.tab()
    expect(consentBox()).toHaveFocus()
    await user.keyboard(' ')
    expect(consentBox()).toBeChecked()
    await user.tab()
    await user.tab()
    expect(closeButton()).toHaveFocus()
    await user.tab()
    expect(sendButton()).toHaveFocus()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(uploads).toHaveLength(1))
    uploads[0].sent()
    await uploads[0].respond(201, { proposal: {}, expiresAt: EXPIRES_AT })

    expect(await dialog().findByText(labels.sent)).toHaveFocus()
    await user.tab()
    await user.keyboard('{Enter}')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('starts again from nothing each time it opens', async () => {
    const { trigger, user } = await openDialog()
    await user.upload(fileInput(), pdf('cv.pdf', 'hello'))
    await dialog().findByText(labels.notPdf)
    await choose(user)
    await user.click(consentBox())
    await user.keyboard('{Escape}')
    expect(trigger).toHaveFocus()

    await user.click(trigger)

    expect(consentBox()).not.toBeChecked()
    expect(dialog().queryByText(chosenLine(pdf()))).not.toBeInTheDocument()
    expect(fileInput()).toHaveAttribute('aria-invalid', 'false')
  })

  it('cannot be closed while sending, and sends once', async () => {
    const { uploads, user } = await openDialog()
    await choose(user)
    await user.click(consentBox())

    await user.dblClick(sendButton())
    await waitFor(() => expect(uploads).toHaveLength(1))

    await user.keyboard('{Escape}')
    await user.click(closeButton())
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(closeButton()).toHaveAttribute('aria-disabled', 'true')
    expect(sendButton()).toHaveAttribute('aria-disabled', 'true')
    expect(fileInput()).toHaveAttribute('aria-disabled', 'true')
    expect(fireEvent.click(fileInput())).toBe(false)
    fireEvent.change(fileInput(), { target: { files: [pdf('other.pdf')] } })
    await user.click(consentBox())
    expect(consentBox()).toBeChecked()
    expect(dialog().getByText(chosenLine(pdf()))).toBeInTheDocument()
    expect(uploads).toHaveLength(1)
  })

  it.each<[string, number, object, Record<string, string>, string]>([
    ['an unreadable PDF', 400, { code: 'unreadable_cv' }, {}, refusals.unreadable_cv()],
    ['too many pages', 400, { code: 'cv_too_many_pages' }, {}, refusals.cv_too_many_pages()],
    ['too much text', 400, { code: 'cv_too_much_text' }, {}, refusals.cv_too_much_text()],
    ['a PDF too heavy', 413, { code: 'cv_too_large' }, {}, refusals.cv_too_large()],
    [
      'the hourly limit',
      429,
      { code: 'cv_import_hourly_limit' },
      { 'Retry-After': '3420' },
      labels.hourlyLimit('57 minutes'),
    ],
    [
      'the hourly limit without a delay',
      429,
      { code: 'cv_import_hourly_limit' },
      {},
      labels.hourlyLimit(),
    ],
    [
      'the request limit',
      429,
      { error: 'Too many requests' },
      { 'Retry-After': '30' },
      apiErrors.rateLimited(30),
    ],
    [
      'the quota of the day',
      503,
      { code: 'cv_import_quota_reached' },
      {},
      `${APP_NAME} est un produit étudiant, avec un très petit budget. Le quota d’IA est atteint pour aujourd’hui : réessayez demain, ou remplissez votre portfolio à la main.`,
    ],
    [
      'an outage of the analysis',
      503,
      { code: 'cv_analysis_unavailable' },
      {},
      refusals.cv_analysis_unavailable(),
    ],
    ['too many CVs being read', 503, {}, {}, apiErrors.server],
    [
      'an import already running',
      409,
      { code: 'upload_in_progress' },
      {},
      refusals.upload_in_progress(),
    ],
    ['an upload too slow', 503, { code: 'upload_expired' }, {}, refusals.upload_expired()],
    [
      'an import turned off',
      404,
      { code: 'cv_imports_disabled' },
      {},
      refusals.cv_imports_disabled(),
    ],
  ])('explains %s and leaves the portfolio alone', async (_, code, body, headers, message) => {
    const page = await openDialog()
    await start(page)
    page.uploads[0].sent()

    await page.uploads[0].respond(code, body, headers)

    expect(await failure()).toBe(withUnchanged(message))
    expect(consentBox()).toBeChecked()
    expect(dialog().getByText(chosenLine(pdf()))).toBeInTheDocument()
    expect(writes(page.calls)).toEqual([IMPORT])
  })

  it('reports a network failure while the file is being sent', async () => {
    const page = await openDialog()
    await start(page)

    await page.uploads[0].fail()

    expect(await failure()).toBe(withUnchanged(apiErrors.network))
  })

  it.each([
    ['a network failure', (page: Page) => page.uploads[0].fail()],
    ['a 502', (page: Page) => page.uploads[0].respond(502)],
    ['a 504', (page: Page) => page.uploads[0].respond(504)],
    ['a 524', (page: Page) => page.uploads[0].respond(524)],
  ])('reports %s during the analysis as an interruption', async (_, interrupt) => {
    const page = await openDialog()
    await start(page)
    page.uploads[0].sent()

    await interrupt(page)

    expect(await failure()).toBe(withUnchanged(labels.interrupted))
  })

  it('asks for a file that changed since it was chosen to be chosen again', async () => {
    const { uploads, user } = await openDialog()
    await choose(user)
    await user.click(consentBox())
    vi.spyOn(Blob.prototype, 'arrayBuffer').mockRejectedValue(
      new DOMException('The file changed', 'NotReadableError'),
    )

    await user.click(sendButton())

    expect(await failure()).toBe(withUnchanged(bundle.unreadable))
    expect(uploads).toHaveLength(0)
  })

  it('retries with the same file, and forgets the failure when the file changes', async () => {
    const page = await openDialog()
    await start(page)
    page.uploads[0].sent()
    await page.uploads[0].respond(503, { code: 'cv_analysis_unavailable' })
    await dialog().findByRole('alert')

    await page.user.click(dialog().getByRole('button', { name: common.retry }))
    await waitFor(() => expect(page.uploads).toHaveLength(2))
    expect(page.uploads[1].form!.get('file')).toBe(page.uploads[0].form!.get('file'))
    expect(dialog().queryByRole('alert')).not.toBeInTheDocument()

    await page.uploads[1].respond(400, { code: 'unreadable_cv' })
    await dialog().findByRole('alert')
    await choose(page.user, pdf('other.pdf'))
    expect(dialog().queryByRole('alert')).not.toBeInTheDocument()
  })

  it.each([
    ['before the file is sent', false, labels.cancelled],
    ['during the analysis', true, labels.cancelledTooLate],
  ])('cancels %s', async (_, sent, message) => {
    const page = await openDialog()
    await start(page)
    page.uploads[0].progress(5, 10)
    if (sent) {
      page.uploads[0].sent()
    }

    await page.user.click(stopButton())

    expect(await dialog().findByText(message)).toHaveAttribute('role', 'status')
    expect(page.uploads[0].aborted).toBe(true)
    expect(sendButton()).toHaveFocus()
    expect(sendButton()).toHaveAttribute('aria-disabled', 'false')
    expect(dialog().queryByRole('alert')).not.toBeInTheDocument()
    expect(consentBox()).toBeChecked()
    expect(writes(page.calls)).toEqual([IMPORT])
  })

  it('counts a file sent again after a session renewal as not sent yet', async () => {
    const page = await openDialog({ [REFRESH]: status(204) })
    await start(page)
    page.uploads[0].sent()
    await page.uploads[0].respond(401)
    await waitFor(() => expect(page.uploads).toHaveLength(2))
    page.uploads[1].progress(5, 10)

    await page.user.click(stopButton())

    expect(await dialog().findByText(labels.cancelled)).toBeInTheDocument()
  })

})
