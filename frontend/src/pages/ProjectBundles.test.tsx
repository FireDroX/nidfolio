import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SETTLE_MS } from '#components/projects/create-with-bundle'
import { account, offline, PORTFOLIO, status, stubApi, type Reply } from '../test/api'
import { renderApp } from '../test/app'
import { json, project, quotaOf } from '../test/projects'
import { stubXhr } from '../test/xhr'
import { texts } from '../texts'

const ME = 'GET /api/auth/me'
const READ = 'GET /api/portfolio/projects'
const QUOTA = 'GET /api/portfolio/projects/quota'
const PREVIEW = 'POST /api/portfolio/preview'
const CREATE = 'POST /api/portfolio/projects/bundle'
const deleteOf = (id: string) => `DELETE /api/portfolio/projects/${id}`

const { projects: labels, collection, list, leave } = texts
const { bundle } = labels

const ORBITE = project('aaaaaaaaaaaaaaaa', 'Orbite')
const ATLAS = project('bbbbbbbbbbbbbbbb', 'Atlas', { playable: true, source: 'static' })
const DELTA = project('dddddddddddddddd', 'Delta', {
  playable: true,
  source: 'static',
  demoUrl: null,
})
const PROJECTS = [ORBITE, ATLAS]
const MEGABYTE = 1024 * 1024

const zipFile = (name = 'game.zip', content = 'PK\u0003\u0004data') => new File([content], name)

const uploaded = (item: object, warnings: object[] = []) => ({
  project: { ...item, playable: true },
  warnings,
})

async function open(replies: Record<string, Reply> = {}, items = PROJECTS) {
  const api = stubApi({ [ME]: account, [READ]: json(items), [QUOTA]: quotaOf(), ...replies })
  const uploads = stubXhr(api.calls)
  const app = renderApp('/projects')
  await screen.findByRole('button', { name: labels.add })
  return { ...api, ...app, uploads, user: userEvent.setup({ applyAccept: false }) }
}

type Page = Awaited<ReturnType<typeof open>>

const toggleName = (action: string, name: string) => ({ name: list.action(action, name) })
const openButton = (name = 'Orbite', action = bundle.open) =>
  screen.getByRole('button', toggleName(action, name))
const panel = (name = 'Orbite', action = bundle.open) =>
  within(screen.getByRole('form', toggleName(action, name)))
const card = (name: string) =>
  within(screen.getByRole('heading', { level: 2, name }).closest('li')!)
const newForm = () => within(screen.getByRole('form', { name: labels.newHeading }))
type Scope = ReturnType<typeof panel>
const fileInput = (scope: Scope, label = bundle.field) =>
  scope.getByLabelText<HTMLInputElement>(label)
const sendButton = (scope: Scope, name = bundle.send) => scope.getByRole('button', { name })
const cancelButton = (scope: Scope) => scope.getByRole('button', { name: bundle.cancel })
const count = (calls: string[], call: string) => calls.filter((other) => other === call).length
const storageLine = (used: string) => screen.getByText(labels.storage(used, '100 Mo'))
const breakFiles = () =>
  vi
    .spyOn(Blob.prototype, 'arrayBuffer')
    .mockRejectedValue(new DOMException('The file changed', 'NotReadableError'))

async function choose(user: Page['user'], input: HTMLElement, file = zipFile()) {
  await user.upload(input, file)
  await screen.findByText(bundle.chosen(file.name, `${file.size} o`))
}

async function sendOn(page: Page, name = 'Orbite', action = bundle.open) {
  await page.user.click(openButton(name, action))
  await choose(page.user, fileInput(panel(name, action)))
  await page.user.click(sendButton(panel(name, action)))
}

const chooseZip = (user: Page['user']) =>
  user.click(newForm().getByRole('radio', { name: bundle.source.zip }))

async function startCreation(page: Page, file = zipFile()) {
  await page.user.click(screen.getByRole('button', { name: labels.add }))
  await chooseZip(page.user)
  await page.user.type(newForm().getByLabelText(labels.name), 'Delta')
  await choose(page.user, fileInput(newForm(), bundle.field), file)
  await page.user.click(newForm().getByRole('button', { name: collection.create }))
  await waitFor(() => expect(page.uploads).toHaveLength(1))
}

async function settle(trigger: () => unknown) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  try {
    await act(async () => {
      await trigger()
    })
    await act(() => vi.advanceTimersByTimeAsync(SETTLE_MS))
  } finally {
    vi.useRealTimers()
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('choosing a ZIP', () => {
  it('works with the keyboard alone', async () => {
    const { uploads, user } = await open()

    openButton().focus()
    await user.keyboard('{Enter}')
    expect(openButton()).toHaveAttribute('aria-expanded', 'true')
    await user.tab()
    expect(
      screen.getByRole('button', toggleName(labels.link.preview, 'Orbite')),
    ).toHaveFocus()
    await user.tab()
    expect(panel().getByRole('radio', { name: bundle.source.zip })).toHaveFocus()
    await user.tab()
    expect(fileInput(panel())).toHaveFocus()
    await choose(user, fileInput(panel()))
    sendButton(panel()).focus()
    await user.keyboard('{Enter}')

    await waitFor(() => expect(uploads).toHaveLength(1))
  })

  it('takes a file dropped on the area', async () => {
    const { uploads, user } = await open()
    await user.click(openButton())
    const area = panel().getByTestId('bundle-drop')

    fireEvent.dragOver(area)
    expect(area).toHaveClass('bg-muted')
    fireEvent.drop(area, { dataTransfer: { files: [zipFile()] } })

    expect(await panel().findByText(bundle.chosen('game.zip', '8 o'))).toBeInTheDocument()
    expect(area).not.toHaveClass('bg-muted')
    await user.click(sendButton(panel()))
    expect(uploads[0].path).toBe(`/api/portfolio/projects/${ORBITE.publicId}/bundle`)
  })

  it('accepts an empty archive and an upper-case extension', async () => {
    const { user } = await open()
    await user.click(openButton())

    await choose(user, fileInput(panel()), zipFile('GAME.ZIP', 'PK\u0005\u0006'))

    expect(fileInput(panel())).toHaveAttribute('aria-invalid', 'false')
  })

  it.each([
    ['a file with another name', [zipFile('game.rar')], bundle.notZip],
    ['a file that only has the name', [zipFile('game.zip', 'hello')], bundle.notZip],
    ['an empty file', [zipFile('game.zip', '')], bundle.empty],
    [
      'a file over the limit of the plan',
      [zipFile('game.zip', `PK\u0003\u0004${'a'.repeat(MEGABYTE)}`)],
      bundle.tooHeavy('1 Mo'),
    ],
    ['several dropped files', [zipFile(), zipFile('other.zip')], bundle.several],
  ])('refuses %s before sending anything', async (_, files, message) => {
    const { calls, user } = await open({ [QUOTA]: quotaOf({ maxBundleBytes: MEGABYTE }) })
    await user.click(openButton())
    expect(fileInput(panel())).toHaveAccessibleDescription(bundle.hint('1 Mo'))

    fireEvent.drop(panel().getByTestId('bundle-drop'), { dataTransfer: { files } })

    expect(await panel().findByRole('alert')).toHaveTextContent(message)
    expect(fileInput(panel())).toHaveAttribute('aria-invalid', 'true')
    expect(fileInput(panel())).toHaveAccessibleDescription(expect.stringContaining(message))
    expect(sendButton(panel())).toHaveAttribute('aria-disabled', 'true')
    await user.click(sendButton(panel()))
    expect(calls.filter((call) => !call.startsWith('GET ') && call !== PREVIEW)).toEqual([])
  })

  it.each([
    ['a click', (page: Page) => page.user.click(fileInput(panel()))],
    [
      'the keyboard',
      async (page: Page) => {
        fileInput(panel()).focus()
        await page.user.keyboard('{Enter}')
      },
    ],
  ])('lets the same path be picked again after %s, keeping the chosen file', async (_, reopen) => {
    const page = await open()
    await page.user.click(openButton())
    await choose(page.user, fileInput(panel()))
    expect(fileInput(panel()).files).toHaveLength(1)

    await reopen(page)

    expect(fileInput(panel()).files).toHaveLength(0)
    expect(panel().getByText(bundle.chosen('game.zip', '8 o'))).toBeInTheDocument()
    expect(sendButton(panel())).toHaveAttribute('aria-disabled', 'false')

    await choose(page.user, fileInput(panel()), zipFile('game.zip', 'PK\u0003\u0004rebuilt'))
    await page.user.click(sendButton(panel()))
    expect((page.uploads[0].form!.get('file') as File).size).toBe(11)
  })

  it('explains how to prepare the ZIP of a built project', async () => {
    const { user } = await open()

    await user.click(openButton())

    expect(panel().getByText(bundle.help.summary)).toBeInTheDocument()
    for (const line of [...bundle.help.steps, bundle.help.limits('50 Mo'), bundle.help.offline]) {
      expect(panel().getByText(line)).toBeInTheDocument()
    }
  })
})

describe('replacing the files of a project', () => {
  it('shows the progress, then the check, then the result', async () => {
    const page = await open()
    const { replies, uploads } = page
    await sendOn(page)

    expect(panel().getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
    uploads[0].progress(512, 1024)
    expect(panel().getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50')
    expect(panel().getByText(bundle.amount('512 o', '1 ko'))).toBeInTheDocument()
    expect(panel().getByText(bundle.sending)).toHaveAttribute('role', 'status')
    uploads[0].sent()
    expect(panel().getByRole('progressbar')).not.toHaveAttribute('aria-valuenow')
    expect(panel().getByText(bundle.checking)).toHaveAttribute('role', 'status')
    replies[QUOTA] = quotaOf({ usedStorageBytes: MEGABYTE })
    await uploads[0].respond(200, uploaded(ORBITE))

    expect(await card('Orbite').findByText(bundle.doneTryIt)).toHaveAttribute('role', 'status')
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(openButton('Orbite', bundle.replace)).toHaveFocus()
    await waitFor(() => expect(storageLine('1 Mo')).toBeInTheDocument())
  })

  it('says that the current version stays online, before and during the upload', async () => {
    const page = await open()
    await page.user.click(openButton('Atlas', bundle.replace))
    const scope = panel('Atlas', bundle.replace)
    expect(scope.getByText(bundle.currentStays)).toBeInTheDocument()

    await choose(page.user, fileInput(scope))
    await page.user.click(sendButton(scope))

    expect(scope.getByText(bundle.currentStays)).toBeInTheDocument()
    expect(openButton('Atlas', bundle.replace)).toHaveAttribute('aria-disabled', 'true')
    await page.user.click(openButton('Atlas', bundle.replace))
    expect(cancelButton(scope)).toBeInTheDocument()
  })

  it.each([
    ['Atlas', bundle.replace, bundle.cancelledReplace],
    ['Orbite', bundle.open, bundle.cancelled],
  ])('can be cancelled while sending the files of %s', async (name, action, message) => {
    const page = await open()
    await sendOn(page, name, action)
    const scope = panel(name, action)
    const reads = count(page.calls, READ)

    cancelButton(scope).focus()
    await page.user.keyboard('{Enter}')

    expect(await scope.findByText(message)).toHaveAttribute('role', 'status')
    expect(page.uploads[0].aborted).toBe(true)
    expect(sendButton(scope)).toHaveFocus()
    expect(scope.getByText(bundle.chosen('game.zip', '8 o'))).toBeInTheDocument()
    expect(scope.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(count(page.calls, QUOTA)).toBeGreaterThan(1)
    expect(count(page.calls, READ)).toBe(reads)
  })

  it('asks before leaving while a file is being sent, and stops it when left', async () => {
    const page = await open()
    await sendOn(page)

    await page.user.click(screen.getByRole('link', { name: texts.layout.home }))
    const dialog = screen.getByRole('alertdialog', { name: leave.title })
    await page.user.click(within(dialog).getByRole('button', { name: leave.confirm }))

    await waitFor(() => expect(page.uploads[0].aborted).toBe(true))
  })

  const refusals = Object.keys(bundle.refusals) as (keyof typeof bundle.refusals)[]

  it.each([
    ...refusals.map((code) => [code, 'jeu/a.js', bundle.refusals[code]('jeu/a.js')] as const),
    ['missing_index', undefined, bundle.refusals.missing_index()] as const,
    ['unknown_code', undefined, texts.apiErrors.unexpected] as const,
  ])('explains a %s refusal of %s and keeps the file', async (code, file, message) => {
    const page = await open()
    await sendOn(page)

    await page.uploads[0].respond(400, { error: 'no', field: 'file', code, file })

    expect(await panel().findByRole('alert')).toHaveTextContent(message)
    expect(panel().getByText(bundle.chosen('game.zip', '8 o'))).toBeInTheDocument()
    expect(sendButton(panel(), texts.common.retry)).toHaveAttribute('aria-disabled', 'false')
  })

  it('lists the external resources as text, the upload being done', async () => {
    const page = await open()
    await sendOn(page)

    await page.uploads[0].respond(
      200,
      uploaded(ORBITE, [
        { file: 'index.html', url: 'https://cdn.example.com/a.js' },
        { file: 'style.css', url: 'https://fonts.example.com/b.woff' },
      ]),
    )

    const warning = await card('Orbite').findByRole('alert')
    expect(warning).toHaveTextContent(bundle.warnings.title)
    expect(within(warning).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      bundle.warnings.item('index.html', 'https://cdn.example.com/a.js'),
      bundle.warnings.item('style.css', 'https://fonts.example.com/b.woff'),
    ])
    expect(warning).toHaveTextContent(bundle.warnings.fix)
    expect(within(warning).queryByRole('link')).not.toBeInTheDocument()
    expect(card('Orbite').getByText(bundle.doneTryIt)).toBeInTheDocument()
  })

  it('reports a connection cut while sending and sends again on demand', async () => {
    const page = await open()
    await sendOn(page, 'Atlas', bundle.replace)
    const scope = panel('Atlas', bundle.replace)
    const reads = count(page.calls, READ)

    await page.uploads[0].fail()

    expect(await scope.findByRole('alert')).toHaveTextContent(
      `${texts.apiErrors.network} ${bundle.stillOnline}`,
    )
    expect(count(page.calls, READ)).toBe(reads)
    await page.user.click(sendButton(scope, texts.common.retry))
    await page.uploads[1].respond(200, uploaded(ATLAS))

    expect(await card('Atlas').findByText(bundle.doneTryIt)).toBeInTheDocument()
    expect(
      within(screen.getByRole('list')).getAllByRole('heading', { level: 2 }),
    ).toHaveLength(2)
  })

  it('asks to pick a changed file again, without sending it', async () => {
    const page = await open()
    await sendOn(page, 'Atlas', bundle.replace)
    const scope = panel('Atlas', bundle.replace)
    await page.uploads[0].respond(400, { error: 'no', field: 'file', code: 'missing_index' })

    const broken = breakFiles()
    await page.user.click(await scope.findByRole('button', { name: texts.common.retry }))

    await waitFor(() => expect(scope.getByRole('alert').textContent).toBe(bundle.unreadable))
    expect(page.uploads).toHaveLength(1)

    broken.mockRestore()
    await choose(page.user, fileInput(scope))
    expect(scope.queryByRole('alert')).not.toBeInTheDocument()
    await page.user.click(sendButton(scope))
    await waitFor(() => expect(page.uploads).toHaveLength(2))
  })

  it('blames a file that changed while being sent, not the connection', async () => {
    const page = await open()
    await sendOn(page)

    breakFiles()
    await page.uploads[0].fail()

    expect((await panel().findByRole('alert')).textContent).toBe(bundle.unreadable)
  })

  it('reloads the list when the project is gone', async () => {
    const page = await open()
    await sendOn(page)

    page.replies[READ] = json([ATLAS])
    await page.uploads[0].respond(404, { error: 'Project not found' })

    expect(await screen.findByText(collection.gone)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Orbite' })).not.toBeInTheDocument()
  })

  it('leads to the preview of a draft portfolio once done', async () => {
    const page = await open({
      [PREVIEW]: json({ url: 'https://sites.example.test/_preview/token' }, 201),
    })
    const tab = { opener: null, location: { replace: vi.fn() }, close: vi.fn() }
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    await sendOn(page)
    await page.uploads[0].respond(200, uploaded(ORBITE))
    await card('Orbite').findByText(bundle.doneTryIt)

    await page.user.click(screen.getByRole('button', toggleName(labels.link.preview, 'Orbite')))

    await waitFor(() =>
      expect(tab.location.replace).toHaveBeenCalledWith(
        'https://sites.example.test/_preview/token/projects/orbite',
      ),
    )
  })

  it('closes the files form on Annuler and gives the focus back to its button', async () => {
    const page = await open()
    await page.user.click(openButton())
    await choose(page.user, fileInput(panel()))

    await page.user.click(panel().getByRole('button', { name: collection.cancel }))

    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(openButton()).toHaveFocus()
    expect(openButton()).toHaveAttribute('aria-expanded', 'false')
    await page.user.click(openButton())
    expect(panel().queryByText(bundle.chosen('game.zip', '8 o'))).not.toBeInTheDocument()
  })

  it('keeps the files form open on Annuler while sending', async () => {
    const page = await open()
    await sendOn(page)
    const close = panel().getByRole('button', { name: collection.cancel })
    expect(close).toHaveAttribute('aria-disabled', 'true')

    await page.user.click(close)

    expect(cancelButton(panel())).toBeInTheDocument()
    expect(page.uploads[0].aborted).toBe(false)
  })

  it('leaves the focus on the page link when the upload ends', async () => {
    const page = await open()
    await sendOn(page)
    const link = screen.getByRole('button', toggleName(labels.link.preview, 'Orbite'))
    link.focus()

    await page.uploads[0].respond(200, uploaded(ORBITE))

    await card('Orbite').findByText(bundle.doneTryIt)
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(link).toHaveFocus()
  })

  it('leaves the switches usable during an upload', async () => {
    const patch = `PATCH /api/portfolio/projects/${ORBITE.publicId}`
    const page = await open({ [patch]: json({ ...ORBITE, published: false }) })
    await sendOn(page)

    const published = screen.getByRole('switch', toggleName(labels.published, 'Orbite'))
    await page.user.click(published)

    await waitFor(() => expect(published).not.toHaveAttribute('aria-disabled', 'true'))
    expect(published).not.toBeChecked()
    expect(page.calls).toContain(patch)
    expect(cancelButton(panel())).toBeInTheDocument()
  })
})

describe('an upload stopped after everything was sent', () => {
  const ONLINE = [{ ...ORBITE, playable: true }, ATLAS]
  type Stop = (page: Page, scope: Scope) => unknown
  const cancel: Stop = (_, scope) => {
    cancelButton(scope).focus()
    fireEvent.click(cancelButton(scope))
  }
  const cut: Stop = (page) => page.uploads.at(-1)!.fail()
  const gatewayTimeout: Stop = (page) => page.uploads.at(-1)!.respond(504)

  async function stopDuringCheck(page: Page, scope: Scope, stop: Stop) {
    page.uploads.at(-1)!.sent()
    await settle(() => stop(page, scope))
  }

  async function expectUnconfirmed(scope: Scope) {
    expect((await scope.findByRole('alert')).textContent).toBe(bundle.unconfirmed)
    expect(scope.queryByText(bundle.cancelled)).not.toBeInTheDocument()
    expect(scope.queryByText(bundle.cancelledReplace)).not.toBeInTheDocument()
    expect(sendButton(scope, texts.common.retry)).toHaveAttribute('aria-disabled', 'false')
    expect(scope.getByText(bundle.chosen('game.zip', '8 o'))).toBeInTheDocument()
  }

  it.each([
    ['a cancel', cancel],
    ['a cut connection', cut],
    ['a gateway timeout', gatewayTimeout],
  ])('reloads the project and claims nothing about a replacement after %s', async (_, stop) => {
    const page = await open()
    await sendOn(page, 'Atlas', bundle.replace)
    const scope = panel('Atlas', bundle.replace)
    const reads = count(page.calls, READ)

    await stopDuringCheck(page, scope, stop)

    await expectUnconfirmed(scope)
    expect(count(page.calls, READ)).toBe(reads + 1)
    expect(card('Atlas').queryByText(bundle.doneTryIt)).not.toBeInTheDocument()
  })

  it.each([
    ['a cancel', cancel, bundle.cancelledTooLate],
    ['a cut connection', cut, bundle.connectionLost],
  ])('states that a first ZIP was saved despite %s', async (_, stop, message) => {
    const page = await open()
    await sendOn(page)

    page.replies[READ] = json(ONLINE)
    await stopDuringCheck(page, panel(), stop)

    expect(await card('Orbite').findByText(message)).toHaveAttribute('role', 'status')
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(openButton('Orbite', bundle.replace)).toBeInTheDocument()
  })

  it.each([
    ['a cancel', cancel],
    ['a cut connection', cut],
  ])('claims nothing about a first ZIP not seen online after %s', async (_, stop) => {
    const page = await open()
    await sendOn(page)

    await stopDuringCheck(page, panel(), stop)

    await expectUnconfirmed(panel())
  })

  it('does not take the files of an earlier unconfirmed upload for the latest ones', async () => {
    const page = await open()
    await sendOn(page)
    await stopDuringCheck(page, panel(), cut)
    await expectUnconfirmed(panel())
    await page.user.click(sendButton(panel(), texts.common.retry))
    await waitFor(() => expect(page.uploads).toHaveLength(2))

    page.replies[READ] = json(ONLINE)
    await stopDuringCheck(page, panel(), cancel)

    await expectUnconfirmed(panel('Orbite', bundle.replace))
    expect(card('Orbite').queryByText(bundle.cancelledTooLate)).not.toBeInTheDocument()
  })

  it.each([
    ['a cancel', cancel],
    ['a cut connection', cut],
  ])('stays unsure when the project cannot be reloaded after %s', async (_, stop) => {
    const page = await open()
    await sendOn(page)

    page.replies[READ] = offline
    await stopDuringCheck(page, panel(), stop)

    await expectUnconfirmed(panel())
  })

  it('does not say nothing is online when a later upload is cancelled', async () => {
    const page = await open()
    await sendOn(page)
    await stopDuringCheck(page, panel(), cut)
    await expectUnconfirmed(panel())
    await page.user.click(sendButton(panel(), texts.common.retry))
    await waitFor(() => expect(page.uploads).toHaveLength(2))

    cancelButton(panel()).focus()
    await page.user.keyboard('{Enter}')

    await waitFor(() => expect(page.uploads[1].aborted).toBe(true))
    await expectUnconfirmed(panel())
    expect(sendButton(panel(), texts.common.retry)).toHaveFocus()
  })

  it.each([
    ['a hidden project', { published: false }, {}],
    ['a hidden Projects page', {}, { config: { version: 1, pages: { projects: false } } }],
    ['a suspended portfolio', {}, { status: 'suspended' }],
  ])('promises no page to try for %s', async (_, changes, portfolioChanges) => {
    const orbite = { ...ORBITE, ...changes }
    const page = await open(
      { 'GET /api/portfolio': json({ ...PORTFOLIO, ...portfolioChanges }) },
      [orbite],
    )
    await sendOn(page)
    await stopDuringCheck(page, panel(), cut)

    expect((await panel().findByRole('alert')).textContent).toBe(bundle.unconfirmedNoPage)
  })

  it.each([
    ['a hidden project', { published: false }, {}],
    ['a hidden Projects page', {}, { config: { version: 1, pages: { projects: false } } }],
    ['a suspended portfolio', {}, { status: 'suspended' }],
  ])('promises no page online for %s', async (_, changes, portfolioChanges) => {
    const orbite = { ...ORBITE, ...changes }
    const page = await open(
      { 'GET /api/portfolio': json({ ...PORTFOLIO, ...portfolioChanges }) },
      [orbite],
    )
    await sendOn(page)

    page.replies[READ] = json([{ ...orbite, playable: true }])
    await stopDuringCheck(page, panel(), cut)

    expect(await card('Orbite').findByText(bundle.connectionLostNoPage)).toBeInTheDocument()
  })

  it('keeps the explanation of a refusal', async () => {
    const page = await open()
    await sendOn(page)
    const reads = count(page.calls, READ)
    page.uploads[0].sent()

    await page.uploads[0].respond(503, { error: 'no', code: 'upload_expired' })

    expect(await panel().findByRole('alert')).toHaveTextContent(bundle.refusals.upload_expired())
    expect(count(page.calls, READ)).toBe(reads)
  })
})

describe('the invitation to try the project', () => {
  it.each([
    ['a hidden project', { published: false }, {}, texts.projects.link.hidden],
    [
      'a hidden Projects page',
      {},
      { config: { version: 1, pages: { projects: false } } },
      texts.projects.link.pageHidden,
    ],
    ['a suspended portfolio', {}, { status: 'suspended' }, texts.projects.link.suspended],
  ])('is left out for %s', async (_, changes, portfolioChanges, reason) => {
    const hidden = { ...ORBITE, ...changes }
    const page = await open(
      { 'GET /api/portfolio': json({ ...PORTFOLIO, ...portfolioChanges }) },
      [hidden],
    )
    await sendOn(page)

    await page.uploads[0].respond(200, uploaded(hidden))

    expect(await card('Orbite').findByText(bundle.done)).toHaveAttribute('role', 'status')
    expect(card('Orbite').queryByText(bundle.doneTryIt)).not.toBeInTheDocument()
    expect(card('Orbite').getByText(reason, { exact: false })).toBeInTheDocument()
  })
})

describe('the space used', () => {
  it('follows a deletion', async () => {
    const page = await open({
      [QUOTA]: quotaOf({ usedStorageBytes: 50 * MEGABYTE }),
      [deleteOf(ATLAS.publicId)]: status(204),
    })
    expect(storageLine('50 Mo')).toBeInTheDocument()

    page.replies[QUOTA] = quotaOf()
    await page.user.click(screen.getByRole('button', toggleName(list.remove, 'Atlas')))
    await page.user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: list.remove }),
    )

    await waitFor(() => expect(storageLine('0 o')).toBeInTheDocument())
  })

  it('says when it could not be updated, and reads it again on demand', async () => {
    const page = await open({ [deleteOf(ATLAS.publicId)]: status(204) })

    page.replies[QUOTA] = status(500)
    await page.user.click(screen.getByRole('button', toggleName(list.remove, 'Atlas')))
    await page.user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: list.remove }),
    )
    expect(await screen.findByText(labels.storageStale)).toBeInTheDocument()

    page.replies[QUOTA] = quotaOf({ usedStorageBytes: MEGABYTE })
    await page.user.click(screen.getByRole('button', { name: texts.common.retry }))

    await waitFor(() => expect(storageLine('1 Mo')).toBeInTheDocument())
    expect(screen.queryByText(labels.storageStale)).not.toBeInTheDocument()
  })
})

describe('creating a project from a ZIP', () => {
  const reread = (page: Page, items: object[]) => {
    page.replies[READ] = json(items)
  }
  const nameKept = () => expect(newForm().getByLabelText(labels.name)).toHaveValue('Delta')
  const fileKept = () =>
    expect(newForm().getByText(bundle.chosen('game.zip', '8 o'))).toBeInTheDocument()

  it('needs no demo address, then shows the project and its warnings', async () => {
    const page = await open()
    await page.user.click(screen.getByRole('button', { name: labels.add }))
    const demo = () => newForm().getByLabelText(labels.demo)
    expect(demo()).toHaveAccessibleDescription(expect.stringContaining(labels.requiredWithoutFile))
    await chooseZip(page.user)
    await choose(page.user, fileInput(newForm(), bundle.field))
    expect(demo()).not.toHaveAccessibleDescription(
      expect.stringContaining(labels.requiredWithoutFile),
    )

    await page.user.type(newForm().getByLabelText(labels.name), 'Delta')
    await page.user.click(newForm().getByRole('button', { name: collection.create }))
    await waitFor(() => expect(page.uploads).toHaveLength(1))

    const { form, method } = page.uploads[0]
    expect(method).toBe('POST')
    expect([...form!.keys()]).toEqual(['project', 'file'])
    expect(JSON.parse(form!.get('project') as string)).toEqual({ name: 'Delta' })
    expect((form!.get('file') as File).name).toBe('game.zip')
    expect(newForm().getByRole('progressbar')).toBeInTheDocument()

    await page.uploads[0].respond(
      201,
      uploaded(DELTA, [{ file: 'index.html', url: 'https://cdn.example.com/a.js' }]),
    )

    expect(await card('Delta').findByRole('alert')).toHaveTextContent(
      'https://cdn.example.com/a.js',
    )
    expect(card('Delta').getByText(bundle.doneTryIt)).toBeInTheDocument()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(screen.getByRole('button', toggleName(collection.edit, 'Delta'))).toHaveFocus()
    expect(count(page.calls, QUOTA)).toBeGreaterThan(1)
  })

  it('counts a chosen file as unsaved', async () => {
    const page = await open()
    await page.user.click(screen.getByRole('button', { name: labels.add }))
    await chooseZip(page.user)
    await choose(page.user, fileInput(newForm(), bundle.field))

    await page.user.click(screen.getByRole('link', { name: texts.layout.home }))

    expect(screen.getByRole('alertdialog', { name: leave.title })).toBeInTheDocument()
  })

  it.each([
    [400, 'missing_index', bundle.refusals.missing_index()],
    [413, 'extracted_too_large', bundle.refusals.extracted_too_large()],
  ])('shows a %i refusal of the file on its field', async (code, reason, message) => {
    const page = await open()
    await startCreation(page)

    await page.uploads[0].respond(code, { error: 'no', field: 'file', code: reason })

    const input = fileInput(newForm(), bundle.field)
    await waitFor(() => expect(input).toHaveAttribute('aria-invalid', 'true'))
    expect(input).toHaveAccessibleDescription(expect.stringContaining(message))
    expect(input).toHaveFocus()
    nameKept()
    fileKept()
  })

  it.each([
    [409, { code: 'storage_limit_reached' }, bundle.refusals.storage_limit_reached()],
    [503, { code: 'upload_expired' }, bundle.refusals.upload_expired()],
    [409, {}, labels.limitReached],
  ])('explains a %i refusal %o and keeps the input', async (code, body, message) => {
    const page = await open()
    await startCreation(page)

    await page.uploads[0].respond(code, { error: 'no', ...body })

    expect(await newForm().findByRole('alert')).toHaveTextContent(message)
    nameKept()
    fileKept()
  })

  it('does not send when the list cannot be read first', async () => {
    const page = await open()
    await page.user.click(screen.getByRole('button', { name: labels.add }))
    await chooseZip(page.user)
    await page.user.type(newForm().getByLabelText(labels.name), 'Delta')
    await choose(page.user, fileInput(newForm(), bundle.field))

    page.replies[READ] = offline
    await page.user.click(newForm().getByRole('button', { name: collection.create }))

    expect(await newForm().findByRole('alert')).toHaveTextContent(texts.apiErrors.network)
    expect(page.uploads).toHaveLength(0)
  })

  it.each([
    ['a cut connection', (page: Page) => page.uploads[0].fail()],
    ['a server failure', (page: Page) => page.uploads[0].respond(500)],
  ])('adopts the project created despite %s', async (_, cut) => {
    const page = await open()
    await startCreation(page)

    reread(page, [...PROJECTS, DELTA])
    await settle(() => cut(page))

    expect(await card('Delta').findByText(bundle.connectionLost)).toBeInTheDocument()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(count(page.calls, CREATE)).toBe(1)
  })

  it.each([
    ['another name', { name: 'Autre' }],
    ['no files', { source: 'link' }],
  ])('does not take a new project with %s for it', async (_, changes) => {
    const page = await open()
    await startCreation(page)

    reread(page, [...PROJECTS, { ...DELTA, ...changes }])
    await settle(() => page.uploads[0].fail())

    expect(await newForm().findByRole('alert')).toHaveTextContent(texts.apiErrors.network)
  })

  it('offers to try again, without sending twice a project that showed up late', async () => {
    const page = await open()
    await startCreation(page)
    await settle(() => page.uploads[0].fail())
    expect(await newForm().findByRole('alert')).toHaveTextContent(texts.apiErrors.network)
    nameKept()
    fileKept()

    reread(page, [...PROJECTS, DELTA])
    await page.user.click(newForm().getByRole('button', { name: texts.common.retry }))

    expect(await card('Delta').findByText(bundle.connectionLost)).toBeInTheDocument()
    expect(count(page.calls, CREATE)).toBe(1)
  })

  it('sends again when the project was not created', async () => {
    const page = await open()
    await startCreation(page)
    await settle(() => page.uploads[0].fail())

    await page.user.click(await newForm().findByRole('button', { name: texts.common.retry }))
    await waitFor(() => expect(page.uploads).toHaveLength(2))
    await page.uploads[1].respond(201, uploaded(DELTA))

    expect(await card('Delta').findByText(bundle.doneTryIt)).toBeInTheDocument()
    expect(count(page.calls, CREATE)).toBe(2)
  })

  it('stays unsure while the list cannot be read, even after a busy server', async () => {
    const page = await open()
    await startCreation(page)
    page.replies[READ] = offline
    await settle(() => page.uploads[0].fail())
    expect(await newForm().findByRole('alert')).toHaveTextContent(texts.apiErrors.network)

    reread(page, PROJECTS)
    await page.user.click(newForm().getByRole('button', { name: texts.common.retry }))
    await waitFor(() => expect(page.uploads).toHaveLength(2))
    await page.uploads[1].respond(409, { error: 'no', code: 'upload_in_progress' })
    expect(await newForm().findByRole('alert')).toHaveTextContent(
      bundle.refusals.upload_in_progress(),
    )

    reread(page, [...PROJECTS, DELTA])
    await page.user.click(newForm().getByRole('button', { name: collection.create }))

    expect(await card('Delta').findByText(bundle.connectionLost)).toBeInTheDocument()
    expect(count(page.calls, CREATE)).toBe(2)
  })

  it('asks to pick a changed file again, still looking for an earlier attempt', async () => {
    const page = await open()
    await startCreation(page)
    await settle(() => page.uploads[0].fail())

    const broken = breakFiles()
    await page.user.click(await newForm().findByRole('button', { name: texts.common.retry }))

    await waitFor(() =>
      expect(newForm().getByRole('alert')).toHaveTextContent(bundle.unreadable),
    )
    expect(count(page.calls, CREATE)).toBe(1)

    broken.mockRestore()
    reread(page, [...PROJECTS, DELTA])
    await choose(page.user, fileInput(newForm(), bundle.field))
    await page.user.click(newForm().getByRole('button', { name: collection.create }))

    expect(await card('Delta').findByText(bundle.connectionLost)).toBeInTheDocument()
    expect(count(page.calls, CREATE)).toBe(1)
  })

  it('is only aborted when cancelled while sending', async () => {
    const page = await open()
    await startCreation(page)
    const reads = count(page.calls, READ)

    await page.user.click(cancelButton(newForm()))

    expect(await newForm().findByRole('alert')).toHaveTextContent(bundle.cancelled)
    expect(page.uploads[0].aborted).toBe(true)
    expect(newForm().getByRole('button', { name: collection.create })).toHaveFocus()
    expect(count(page.calls, READ)).toBe(reads)
    nameKept()
    fileKept()
  })

  async function cancelDuringCheck(page: Page) {
    page.uploads[0].sent()
    await settle(() => fireEvent.click(cancelButton(newForm())))
  }

  it.each([
    ['nothing was created', PROJECTS, 0],
    ['the project was created', [...PROJECTS, DELTA], 1],
  ])('leaves nothing online when cancelled and %s', async (_, items, deletions) => {
    const page = await open({ [deleteOf(DELTA.publicId)]: status(204) })
    await startCreation(page)

    reread(page, items)
    await cancelDuringCheck(page)

    expect(await newForm().findByRole('alert')).toHaveTextContent(bundle.cancelled)
    expect(count(page.calls, deleteOf(DELTA.publicId))).toBe(deletions)
    expect(screen.queryByRole('heading', { name: 'Delta' })).not.toBeInTheDocument()
    nameKept()
    fileKept()
  })

  it('says that the project stayed when it could not be deleted', async () => {
    const page = await open({ [deleteOf(DELTA.publicId)]: status(500) })
    await startCreation(page)

    reread(page, [...PROJECTS, DELTA])
    await cancelDuringCheck(page)

    expect(await card('Delta').findByText(bundle.cancelFailed)).toBeInTheDocument()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
  })

  it('says that the cancellation could not be confirmed', async () => {
    const page = await open()
    await startCreation(page)

    page.replies[READ] = offline
    await cancelDuringCheck(page)

    expect(await newForm().findByRole('alert')).toHaveTextContent(bundle.cancelUnconfirmed)
    fileKept()
  })

  it('does not look for the project after a definitive refusal', async () => {
    const page = await open()
    await startCreation(page)
    const reads = count(page.calls, READ)

    await page.uploads[0].respond(403)

    expect(await newForm().findByRole('alert')).toHaveTextContent(texts.apiErrors.forbidden)
    expect(count(page.calls, READ)).toBe(reads)
  })
})
