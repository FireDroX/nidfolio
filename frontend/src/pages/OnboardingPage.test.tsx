import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  account,
  deferred,
  offline,
  PORTFOLIO,
  portfolio,
  status,
  stubApi,
  type Reply,
} from '../test/api'
import { renderApp } from '../test/app'
import { texts } from '../texts'

const PORTFOLIO_CALL = 'GET /api/portfolio'
const TEMPLATES = 'GET /api/templates'
const CREATE = 'POST /api/portfolio'

const { username: labels, template: templateLabels } = texts.onboarding

const check = (username: string) =>
  `GET /api/portfolio/username-availability?username=${username}`
const answer =
  (value: string): Reply =>
  () =>
    Response.json({ status: value })
const failure = (code: number, field?: string): Reply => {
  return () => Response.json({ error: 'Refused', field }, { status: code })
}
const created: Reply = () => Response.json(PORTFOLIO, { status: 201 })

const TEMPLATE_LIST = [
  { slug: 'signature', name: 'Signature' },
  { slug: 'minimal', name: 'Minimal' },
]
const templateList =
  (list = TEMPLATE_LIST): Reply =>
  () =>
    Response.json(list)

const input = () => screen.getByLabelText<HTMLInputElement>(labels.label)
const result = () => document.getElementById('username-status')!
const continueButton = () => screen.getByRole('button', { name: labels.continue })
const terms = () => screen.getByRole<HTMLInputElement>('checkbox', { name: labels.acceptTerms })
const termsStatus = () => document.getElementById('terms-status')!
const submitButton = () => screen.getByRole('button', { name: templateLabels.submit })
const backButton = () => screen.getByRole('button', { name: templateLabels.back })
const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name })
const heading = (name: string) => screen.findByRole('heading', { name })
const settle = (ms = 20) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))
const advance = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const type = (value: string) => fireEvent.change(input(), { target: { value } })
const count = (calls: string[], call: string) => calls.filter((made) => made === call).length
const checks = (calls: string[]) => calls.filter((call) => call.includes('username-availability'))

async function open(overrides: Record<string, Reply> = {}) {
  const api = stubApi({
    'GET /api/auth/me': account,
    [PORTFOLIO_CALL]: status(404),
    [TEMPLATES]: templateList(),
    [check('ada')]: answer('available'),
    ...overrides,
  })
  const app = renderApp('/onboarding')
  await heading(labels.heading)
  return { ...api, ...app, user: userEvent.setup() }
}

async function openAccepted(overrides: Record<string, Reply> = {}) {
  const opened = await open(overrides)
  fireEvent.click(terms())
  return opened
}

async function shows(text: string) {
  await vi.waitFor(() => expect(result()).toHaveTextContent(text), { timeout: 2000 })
}

async function reachTemplates(overrides: Record<string, Reply> = {}) {
  const opened = await openAccepted(overrides)
  type('ada')
  await shows(labels.status.available)
  await opened.user.click(continueButton())
  await heading(templateLabels.heading)
  return opened
}

describe('OnboardingPage', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  describe('progress', () => {
    const { names, states } = texts.onboarding.progress
    const steps = () => within(screen.getByRole('main')).getAllByRole('listitem')

    it('marks the first step as current, the second as to do', async () => {
      await open()

      const [first, second] = steps()
      expect(first).toHaveTextContent(`${names.username}${states.current}`)
      expect(first).toHaveAttribute('aria-current', 'step')
      expect(second).toHaveTextContent(`${names.template}${states.todo}`)
      expect(second).not.toHaveAttribute('aria-current')
    })

    it('marks the first step as done once the second one is reached', async () => {
      await reachTemplates()

      const [first, second] = steps()
      expect(first).toHaveTextContent(`${names.username}${states.done}`)
      expect(first).not.toHaveAttribute('aria-current')
      expect(first.querySelector('svg')!.closest('[aria-hidden="true"]')).not.toBeNull()
      expect(second).toHaveTextContent(`${names.template}${states.current}`)
      expect(second).toHaveAttribute('aria-current', 'step')
    })
  })

  describe('username', () => {
    it('states the step, the rule and the address from the configuration', async () => {
      await open()

      expect(screen.getByText(texts.onboarding.step(1))).toBeInTheDocument()
      expect(screen.getByText(labels.rules)).toBeInTheDocument()
      expect(
        screen.getByText(`https://sites.example.test/${labels.placeholder}`),
      ).toBeInTheDocument()
      await vi.waitFor(() => expect(document.title).toBe(texts.pageTitle(labels.title, 'Atelier')))

      type('ada')

      expect(screen.getByText('https://sites.example.test/ada')).toBeInTheDocument()
    })

    it('takes what is typed as it is', async () => {
      const { user, calls } = await open({ [check('Ada')]: answer('invalid') })

      await user.type(input(), 'Ada')
      await shows(labels.status.invalid)

      expect(input()).toHaveValue('Ada')
      expect(calls).toContain(check('Ada'))
      expect(input()).toHaveAttribute('autocapitalize', 'none')
      expect(input()).toHaveAttribute('autocorrect', 'off')
      expect(input()).toHaveAttribute('autocomplete', 'off')
      expect(input()).toHaveAttribute('spellcheck', 'false')
      expect(input()).toHaveAttribute('maxlength', '64')
    })

    it('sends one request once the typing pauses, none for an empty input', async () => {
      const { calls } = await open()
      vi.useFakeTimers()

      for (const value of ['a', 'ad', 'ada']) {
        type(value)
        await advance(399)
      }
      expect(checks(calls)).toEqual([])
      expect(result()).toHaveTextContent(labels.status.checking)

      await advance(1)
      expect(checks(calls)).toEqual([check('ada')])

      type('')
      await advance(1000)
      expect(checks(calls)).toEqual([check('ada')])
      expect(result()).toBeEmptyDOMElement()
    })

    it.each([
      ['available', false],
      ['invalid', true],
      ['reserved', true],
      ['taken', true],
    ] as const)('announces a %s username', async (value, invalid) => {
      await open({ [check('ada')]: answer(value) })

      type('ada')
      await shows(labels.status[value])

      expect(result()).toHaveAttribute('role', 'status')
      expect(result().querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
      expect(input()).toHaveAttribute('aria-invalid', String(invalid))
      expect(input().getAttribute('aria-describedby')?.split(' ')).toContain(result().id)
    })

    it('has a distinct message for each result', () => {
      expect(new Set(Object.values(labels.status)).size).toBe(5)
    })

    it('ignores a late answer to an earlier input', async () => {
      const late = deferred()
      const current = deferred()
      const { calls } = await open({ [check('ad')]: late.reply, [check('ada')]: current.reply })

      type('ad')
      await vi.waitFor(() => expect(calls).toContain(check('ad')))
      type('ada')
      await act(async () => late.resolve(Response.json({ status: 'taken' })))
      expect(result()).toHaveTextContent(labels.status.checking)

      await vi.waitFor(() => expect(calls).toContain(check('ada')))
      await act(async () => current.resolve(Response.json({ status: 'available' })))
      expect(result()).toHaveTextContent(labels.status.available)
    })

    it('keeps the last result when an older answer arrives after it', async () => {
      const late = deferred()
      const { calls } = await open({ [check('ad')]: late.reply })

      type('ad')
      await vi.waitFor(() => expect(calls).toContain(check('ad')))
      type('ada')
      await shows(labels.status.available)
      await act(async () => late.resolve(Response.json({ status: 'taken' })))
      await settle()

      expect(result()).toHaveTextContent(labels.status.available)
      expect(input()).toHaveAttribute('aria-invalid', 'false')
    })

    it.each([
      ['a network failure', offline, texts.apiErrors.network],
      [
        'a rate limit',
        status(429, { 'Retry-After': '42' }),
        texts.apiErrors.rateLimited(42),
      ],
    ])('keeps the input and retries after %s', async (_, reply, message) => {
      const { user, replies } = await open({ [check('ada')]: reply })

      type('ada')
      expect(await screen.findByRole('alert', {}, { timeout: 2000 })).toHaveTextContent(message)
      expect(input()).toHaveValue('ada')

      replies[check('ada')] = answer('available')
      await user.click(screen.getByRole('button', { name: texts.common.retry }))
      await shows(labels.status.available)

      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('asks for a username before continuing', async () => {
      const { user, calls } = await open()

      await user.click(continueButton())

      expect(result()).toHaveTextContent(labels.required)
      expect(input()).toHaveFocus()
      expect(continueButton()).toBeEnabled()
      expect(checks(calls)).toEqual([])
    })

    it('continues by itself when Enter was pressed during the check', async () => {
      const pending = deferred()
      const { user, calls } = await openAccepted({ [check('ada')]: pending.reply })

      await user.type(input(), 'ada{Enter}')
      await vi.waitFor(() => expect(calls).toContain(check('ada')))
      expect(screen.getByText(texts.onboarding.step(1))).toBeInTheDocument()
      await act(async () => pending.resolve(Response.json({ status: 'available' })))

      expect(await heading(templateLabels.heading)).toHaveFocus()
    })

    it('does not continue when the awaited username is refused', async () => {
      const { user, replies } = await openAccepted({ [check('ada')]: answer('taken') })

      await user.type(input(), 'ada{Enter}')
      await shows(labels.status.taken)

      expect(screen.getByText(texts.onboarding.step(1))).toBeInTheDocument()

      replies[check('adb')] = answer('available')
      type('adb')
      await shows(labels.status.available)
      expect(screen.getByText(texts.onboarding.step(1))).toBeInTheDocument()
    })

    it('forgets the request to continue after an edit', async () => {
      const { user } = await openAccepted({ [check('adab')]: answer('available') })

      await user.type(input(), 'ada{Enter}')
      await user.type(input(), 'b')
      await shows(labels.status.available)
      await settle()

      expect(screen.getByText(texts.onboarding.step(1))).toBeInTheDocument()
    })

    it('goes back to the input of a refused username', async () => {
      const { user } = await open({ [check('ada')]: answer('reserved') })
      type('ada')
      await shows(labels.status.reserved)

      await user.click(continueButton())

      expect(input()).toHaveFocus()
      expect(screen.getByText(texts.onboarding.step(1))).toBeInTheDocument()
    })

    it('checks again when continuing after a failure', async () => {
      const { user, replies, calls } = await open({ [check('ada')]: offline })
      type('ada')
      await screen.findByRole('alert', {}, { timeout: 2000 })

      replies[check('ada')] = answer('available')
      await user.click(continueButton())
      await shows(labels.status.available)

      expect(checks(calls)).toHaveLength(2)
      expect(screen.getByText(texts.onboarding.step(1))).toBeInTheDocument()
    })
  })

  describe('terms of use', () => {
    it('are never accepted in advance, and linked beside the box', async () => {
      await open()

      expect(terms()).not.toBeChecked()
      expect(terms()).toBeRequired()
      expect(terms()).toHaveAccessibleName(labels.acceptTerms)
      expect(termsStatus()).toBeEmptyDOMElement()
      const link = screen.getByRole('link', { name: texts.legal.newTab(labels.readTerms) })
      expect(link).toHaveAttribute('href', 'https://sites.example.test/terms?lang=fr')
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noreferrer')
      expect(link.closest('label')).toBeNull()
    })

    it('block the next step until they are accepted', async () => {
      const { user } = await open()
      type('ada')
      await shows(labels.status.available)

      await user.click(continueButton())

      expect(screen.getByText(texts.onboarding.step(1))).toBeInTheDocument()
      expect(termsStatus()).toHaveTextContent(labels.termsRequired)
      expect(termsStatus()).toHaveAttribute('role', 'status')
      expect(terms()).toHaveFocus()
      expect(terms()).toHaveAttribute('aria-invalid', 'true')
      expect(terms()).toHaveAccessibleDescription(labels.termsRequired)

      await user.click(terms())
      expect(termsStatus()).toBeEmptyDOMElement()
      expect(terms()).toHaveAttribute('aria-invalid', 'false')
      await user.click(continueButton())
      await heading(templateLabels.heading)
    })

    it('do not remember a request to continue made without them', async () => {
      const pending = deferred()
      const { user, calls } = await open({ [check('ada')]: pending.reply })

      await user.type(input(), 'ada{Enter}')
      expect(termsStatus()).toHaveTextContent(labels.termsRequired)
      await vi.waitFor(() => expect(calls).toContain(check('ada')))
      await act(async () => pending.resolve(Response.json({ status: 'available' })))
      await settle()

      expect(screen.getByText(texts.onboarding.step(1))).toBeInTheDocument()
    })

    it('forget the request to continue when unticked during the check', async () => {
      const pending = deferred()
      const { user, calls } = await openAccepted({ [check('ada')]: pending.reply })

      await user.type(input(), 'ada{Enter}')
      await user.click(terms())
      await vi.waitFor(() => expect(calls).toContain(check('ada')))
      await act(async () => pending.resolve(Response.json({ status: 'available' })))
      await settle()

      expect(screen.getByText(texts.onboarding.step(1))).toBeInTheDocument()
    })

    it('stay accepted after going back', async () => {
      const { user } = await reachTemplates()

      await user.click(backButton())

      expect(terms()).toBeChecked()
    })
  })

  describe('template', () => {
    it('shows each template with its preview, none chosen', async () => {
      await reachTemplates({
        [TEMPLATES]: templateList([...TEMPLATE_LIST, { slug: 'future', name: 'Future' }]),
      })

      expect(screen.getByText(texts.onboarding.step(2))).toBeInTheDocument()
      expect(screen.getByText('https://sites.example.test/ada')).toBeInTheDocument()
      expect(screen.getByRole('group', { name: templateLabels.legend })).toBeInTheDocument()
      expect(screen.getAllByRole('radio')).toHaveLength(3)
      for (const choice of screen.getAllByRole('radio')) {
        expect(choice).not.toBeChecked()
      }
      for (const slug of ['signature', 'minimal']) {
        const image = document.querySelector(`img[src*="${slug}"]`)
        expect(image).toHaveAttribute('alt', '')
        expect(image).toHaveAttribute('width', '960')
        expect(image).toHaveAttribute('height', '600')
      }
      expect(document.querySelectorAll('img')).toHaveLength(2)
      expect(radio('Future')).toBeInTheDocument()
      await vi.waitFor(() =>
        expect(document.title).toBe(texts.pageTitle(templateLabels.title, 'Atelier')),
      )
    })

    it('asks for a choice before creating', async () => {
      const { user, calls } = await reachTemplates()

      await user.click(submitButton())

      expect(screen.getByRole('alert')).toHaveTextContent(templateLabels.required)
      expect(radio('Signature')).toHaveFocus()
      expect(calls).not.toContain(CREATE)

      await user.click(radio('Minimal'))
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('keeps the username and the choice between the two steps', async () => {
      const { user, calls } = await reachTemplates()
      await user.click(radio('Minimal'))

      await user.click(backButton())

      expect(input()).toHaveValue('ada')
      expect(input()).toHaveFocus()
      await user.click(continueButton())
      expect(await heading(templateLabels.heading)).toHaveFocus()
      expect(radio('Minimal')).toBeChecked()
      expect(checks(calls)).toHaveLength(1)
    })

    it('waits for the templates, then retries a failure without losing anything', async () => {
      const pending = deferred()
      const { user, replies } = await reachTemplates({ [TEMPLATES]: pending.reply })

      expect(screen.getByText(templateLabels.loading)).toHaveAttribute('role', 'status')
      expect(screen.queryByRole('button', { name: templateLabels.submit })).not.toBeInTheDocument()

      await act(async () => pending.resolve(new Response(null, { status: 500 })))
      expect(screen.getByRole('alert')).toHaveTextContent(texts.apiErrors.server)

      replies[TEMPLATES] = templateList()
      await user.click(screen.getByRole('button', { name: texts.common.retry }))
      await user.click(await screen.findByRole('radio', { name: 'Minimal' }))

      expect(screen.getByText('https://sites.example.test/ada')).toBeInTheDocument()
    })

    it('says when there is no template', async () => {
      await reachTemplates({ [TEMPLATES]: templateList([]) })

      expect(await screen.findByText(templateLabels.empty)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: templateLabels.submit })).not.toBeInTheDocument()
    })
  })

  describe('creation', () => {
    it('creates the draft with the keyboard only, then shows it', async () => {
      const { user, bodies, address, calls } = await open({ [CREATE]: created })

      await user.tab()
      await user.tab()
      await user.tab()
      await user.tab()
      await user.tab()
      await user.tab()
      expect(screen.getByRole('button', { name: texts.layout.signOut })).toHaveFocus()
      await user.tab()
      await user.tab()
      await user.tab()
      await user.tab()
      expect(input()).toHaveFocus()
      await user.keyboard('ada')
      await user.tab()
      expect(terms()).toHaveFocus()
      await user.keyboard(' ')
      expect(terms()).toBeChecked()
      await user.tab()
      await user.tab()
      expect(continueButton()).toHaveFocus()
      await user.keyboard('{Enter}')
      const templateHeading = await heading(templateLabels.heading)
      await vi.waitFor(() => expect(templateHeading).toHaveFocus())
      await user.tab()
      expect(radio('Signature')).toHaveFocus()
      await user.keyboard('{ArrowRight}')
      expect(radio('Minimal')).toBeChecked()
      await user.keyboard('{Enter}')

      await heading(texts.home.heading)
      expect(address()).toBe('/')
      await vi.waitFor(() => expect(screen.getByRole('main')).toHaveFocus())
      expect(screen.getByRole('navigation')).toBeInTheDocument()
      expect(screen.getByText(PORTFOLIO.url)).toBeInTheDocument()
      expect(bodies).toEqual([{ username: 'ada', template: 'minimal', acceptsTerms: true }])
      expect(count(calls, CREATE)).toBe(1)
    })

    it('sends one creation for a double click or a double Enter', async () => {
      const pending = deferred()
      const { user, calls } = await reachTemplates({ [CREATE]: pending.reply })
      await user.click(radio('Minimal'))

      await user.dblClick(submitButton())
      await user.keyboard('{Enter}{Enter}')

      expect(count(calls, CREATE)).toBe(1)
      expect(screen.getByText(templateLabels.creating)).toHaveAttribute('role', 'status')
      expect(submitButton()).toHaveAttribute('aria-disabled', 'true')
      await user.click(backButton())
      expect(screen.getByText(texts.onboarding.step(2))).toBeInTheDocument()

      await act(async () => pending.resolve(Response.json(PORTFOLIO, { status: 201 })))
      await heading(texts.home.heading)
    })

    it('ignores a late "no portfolio" once it is created', async () => {
      const pending = deferred()
      const { user, replies, address } = await reachTemplates({ [CREATE]: created })
      await user.click(radio('Minimal'))
      replies[PORTFOLIO_CALL] = pending.reply
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
      act(() => void document.dispatchEvent(new Event('visibilitychange')))

      await user.click(submitButton())
      await heading(texts.home.heading)
      await act(async () => pending.resolve(new Response(null, { status: 404 })))
      await settle()

      expect(address()).toBe('/')
      expect(screen.getByRole('heading', { name: texts.home.heading })).toBeInTheDocument()
    })

    it('keeps the input and the template when the username was taken meanwhile', async () => {
      const { user, replies, calls } = await reachTemplates({ [CREATE]: failure(409, 'username') })
      await user.click(radio('Minimal'))

      await user.click(submitButton())

      await heading(labels.heading)
      expect(result()).toHaveTextContent(labels.status.taken)
      expect(input()).toHaveValue('ada')
      await vi.waitFor(() => expect(input()).toHaveFocus())
      expect(input()).toHaveAttribute('aria-invalid', 'true')
      await settle(500)
      expect(result()).toHaveTextContent(labels.status.taken)
      expect(checks(calls)).toHaveLength(1)

      replies[check('adb')] = answer('available')
      replies[CREATE] = created
      type('adb')
      await shows(labels.status.available)
      await user.click(continueButton())
      expect(radio('Minimal')).toBeChecked()
      await user.click(submitButton())
      await heading(texts.home.heading)
    })

    it('checks a refused username again to say why', async () => {
      const { user, replies, calls } = await reachTemplates({ [CREATE]: failure(400, 'username') })
      await user.click(radio('Minimal'))
      replies[check('ada')] = answer('reserved')

      await user.click(submitButton())

      await heading(labels.heading)
      await shows(labels.status.reserved)
      expect(input()).toHaveValue('ada')
      expect(input()).toHaveFocus()
      expect(checks(calls)).toHaveLength(2)
    })

    it('reloads the templates and clears a choice that is gone', async () => {
      const { user, replies, calls } = await reachTemplates({
        [CREATE]: failure(400, 'template'),
      })
      await user.click(radio('Minimal'))
      replies[TEMPLATES] = templateList([TEMPLATE_LIST[0]])
      calls.length = 0

      await user.click(submitButton())

      await vi.waitFor(() => expect(screen.getAllByRole('radio')).toHaveLength(1))
      expect(screen.getByRole('alert')).toHaveTextContent(templateLabels.unavailable)
      expect(radio('Signature')).not.toBeChecked()
      expect(calls).toEqual([CREATE, TEMPLATES])

      await user.click(submitButton())
      expect(screen.getByRole('alert')).toHaveTextContent(templateLabels.required)
      expect(count(calls, CREATE)).toBe(1)
    })

    it('keeps a refused choice that is still listed', async () => {
      const { user, calls } = await reachTemplates({ [CREATE]: failure(400, 'template') })
      await user.click(radio('Minimal'))
      calls.length = 0

      await user.click(submitButton())
      await settle()

      expect(calls).toEqual([CREATE, TEMPLATES])
      expect(screen.getByRole('alert')).toHaveTextContent(templateLabels.unavailable)
      expect(radio('Minimal')).toBeChecked()
    })

    it('shows the portfolio the account already has', async () => {
      const { user, replies, address } = await reachTemplates({ [CREATE]: failure(409) })
      await user.click(radio('Minimal'))
      replies[PORTFOLIO_CALL] = portfolio

      await user.click(submitButton())

      await heading(texts.home.heading)
      expect(address()).toBe('/')
    })

    it.each([
      ['fails', offline, texts.apiErrors.network],
      ['finds nothing', status(404), texts.apiErrors.unexpected],
    ])('reports it when reading the existing portfolio %s', async (_, reply, message) => {
      const { user, replies } = await reachTemplates({ [CREATE]: failure(409) })
      await user.click(radio('Minimal'))
      replies[PORTFOLIO_CALL] = reply

      await user.click(submitButton())

      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      expect(radio('Minimal')).toBeChecked()

      replies[PORTFOLIO_CALL] = portfolio
      await user.click(submitButton())
      await heading(texts.home.heading)
    })

    it.each([
      ['a network failure', offline, texts.apiErrors.network],
      ['a rate limit', status(429, { 'Retry-After': '9' }), texts.apiErrors.rateLimited(9)],
      ['a server error', status(500), texts.apiErrors.server],
    ])('can be sent again after %s', async (_, reply, message) => {
      const { user, replies, calls, bodies } = await reachTemplates({ [CREATE]: reply })
      await user.click(radio('Minimal'))

      await user.click(submitButton())

      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      expect(screen.getByText('https://sites.example.test/ada')).toBeInTheDocument()
      expect(radio('Minimal')).toBeChecked()
      expect(submitButton()).toHaveAttribute('aria-disabled', 'false')

      replies[CREATE] = created
      await user.click(submitButton())

      await heading(texts.home.heading)
      expect(count(calls, CREATE)).toBe(2)
      expect(bodies[1]).toEqual(bodies[0])
    })
  })
})
