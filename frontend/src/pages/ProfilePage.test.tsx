import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Profile } from '#api/profile'
import {
  account,
  deferred,
  offline,
  portfolio,
  PORTFOLIO,
  status,
  stubApi,
  writes,
  type Reply,
} from '../test/api'
import { renderApp } from '../test/app'
import { texts } from '../texts'

const ME = 'GET /api/auth/me'
const PORTFOLIO_CALL = 'GET /api/portfolio'
const LOGOUT = 'POST /api/auth/logout'
const REFRESH = 'POST /api/auth/refresh'
const READ = 'GET /api/portfolio/profile'
const PATCH = 'PATCH /api/portfolio/profile'
const PUT_AVAILABILITY = 'PUT /api/portfolio/availability'
const DELETE_AVAILABILITY = 'DELETE /api/portfolio/availability'
const PUT_LINKS = 'PUT /api/portfolio/links'

const { identity, availability, links } = texts.profile
const { form: formTexts, leave, list } = texts

const PROFILE: Profile = {
  displayName: 'Ada Lovelace',
  headline: { fr: 'Développeuse', en: null },
  bio: { fr: 'Ma présentation', en: null },
  about: { fr: null, en: null },
  location: 'Lyon',
  contactEmail: null,
  defaultLocale: 'fr',
  availability: null,
  links: [],
  hasAvatar: false,
}

const TWO_LINKS: Profile['links'] = [
  { kind: 'github', label: 'GitHub', url: 'https://github.com/ada' },
  { kind: 'website', label: 'Blog', url: 'https://example.org/' },
]

const answer =
  (changes: Partial<Profile> = {}): Reply =>
  () =>
    Response.json({ ...PROFILE, ...changes })

const refusal =
  (field?: string): Reply =>
  () =>
    Response.json({ error: 'Refused by the server', field }, { status: 400 })

async function open(changes: Partial<Profile> = {}, replies: Record<string, Reply> = {}) {
  const api = stubApi({ [ME]: account, [READ]: answer(changes), ...replies })
  const app = renderApp('/profile')
  await screen.findByRole('form', { name: identity.heading })
  return { ...api, ...app, user: userEvent.setup() }
}

const section = (name: string) => within(screen.getByRole('form', { name }))
const profileForm = () => section(identity.heading)
const availabilityForm = () => section(availability.heading)
const linksForm = () => section(links.heading)

const input = (label: string) => screen.getByLabelText<HTMLInputElement>(label)
const displayName = () => input(identity.displayName)
const french = (label: string) => input(formTexts.french(label))
const english = (label: string) => input(formTexts.optionalEnglish(label))

const saveProfile = () => screen.getByRole('button', { name: identity.save })
const saveAvailabilityButton = () => screen.getByRole('button', { name: availability.save })
const saveLinksButton = () => screen.getByRole('button', { name: links.save })
const addLink = () => screen.getByRole('button', { name: links.add })
const listButton = (action: string, name: string) =>
  screen.getByRole('button', { name: list.action(action, name) })
const lookingFor = () => screen.getByRole('combobox', { name: availability.lookingFor })
const labelInputs = () => linksForm().getAllByLabelText<HTMLInputElement>(links.label)
const addresses = () => linksForm().getAllByLabelText<HTMLInputElement>(links.address)
const labels = () => labelInputs().map((field) => field.value)

const paste = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } })
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))

function beforeUnload() {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

const highlighted = () => [...document.querySelectorAll('[data-variant="mark"]')]
const goHome = () => userEvent.click(screen.getByRole('link', { name: texts.layout.home }))
const leaveDialog = () => screen.queryByRole('alertdialog', { name: leave.title })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ProfilePage loading', () => {
  it('is reached from the navigation, after home', async () => {
    stubApi({ [ME]: account, [READ]: answer() })
    const { address } = renderApp('/')
    const navigation = await screen.findByRole('navigation')
    expect(
      within(navigation)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      texts.layout.home,
      texts.layout.profile,
      texts.layout.path,
      texts.layout.skills,
      texts.layout.projects,
      texts.layout.appearance,
      texts.layout.account,
    ])

    await userEvent.click(screen.getByRole('link', { name: texts.layout.profile }))

    await screen.findByRole('form', { name: identity.heading })
    expect(address()).toBe('/profile')
    expect(screen.getByRole('main')).toHaveFocus()
    expect(document.title).toContain(texts.profile.title)
  })

  it('shows the stored profile', async () => {
    await open({
      availability: { lookingFor: 'job', availableFrom: '2027-03-01', durationMonths: 6 },
      links: TWO_LINKS,
    })

    expect(displayName()).toHaveValue('Ada Lovelace')
    expect(french(identity.headline)).toHaveValue('Développeuse')
    expect(english(identity.headline)).toHaveValue('')
    expect(input(identity.location)).toHaveValue('Lyon')
    expect(lookingFor()).toHaveValue('job')
    expect(input(availability.availableFrom)).toHaveValue('2027-03-01')
    expect(input(availability.duration)).toHaveValue('6')
    expect(labels()).toEqual(['GitHub', 'Blog'])
  })

  it('leads to the onboarding without a portfolio', async () => {
    const { calls } = stubApi({
      [ME]: account,
      [PORTFOLIO_CALL]: status(404),
      'GET /api/templates': () => Response.json([]),
    })
    const { address } = renderApp('/profile')

    await screen.findByRole('heading', { name: texts.onboarding.username.heading })

    expect(address()).toBe('/onboarding')
    expect(calls).not.toContain(READ)
    expect(screen.queryByRole('link', { name: texts.layout.profile })).not.toBeInTheDocument()
  })

  it.each([
    ['a network failure', offline, texts.apiErrors.network],
    ['a server error', status(500), texts.apiErrors.server],
  ])('reports %s and retries', async (_, reply, message) => {
    const { replies } = stubApi({ [ME]: account, [READ]: reply })
    renderApp('/profile')

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    replies[READ] = answer()
    await userEvent.click(screen.getByRole('button', { name: texts.common.retry }))

    await screen.findByRole('form', { name: identity.heading })
  })
})

describe('ProfilePage languages', () => {
  it('labels English as optional and says what a visitor sees without it', async () => {
    await open()

    for (const label of [identity.headline, identity.bio, identity.about]) {
      const group = within(screen.getByRole('group', { name: label }))
      expect(group.getByLabelText(formTexts.french(label))).toHaveAttribute('lang', 'fr')
      expect(group.getByLabelText(formTexts.optionalEnglish(label))).toHaveAttribute('lang', 'en')
    }
    expect(english(identity.headline)).toHaveAccessibleDescription(
      expect.stringContaining(identity.noEnglishHeadline),
    )
    expect(english(identity.bio)).toHaveAccessibleDescription(
      expect.stringContaining(identity.englishFallback),
    )
    expect(english(identity.about)).toHaveAccessibleDescription(
      expect.stringContaining(identity.englishFallback),
    )
  })

  it('requires the English headline when English is the default language', async () => {
    const { calls, user } = await open({
      defaultLocale: 'en',
      headline: { fr: null, en: 'Developer' },
    })
    const headline = input(formTexts.english(identity.headline))

    expect(screen.queryByText(identity.noEnglishHeadline)).not.toBeInTheDocument()
    await user.clear(headline)
    await user.click(saveProfile())

    expect(headline).toHaveFocus()
    expect(headline).toHaveAccessibleDescription(
      expect.stringContaining(identity.headlineRequired),
    )
    expect(french(identity.headline)).not.toBeInvalid()
    expect(writes(calls)).toEqual([])
  })
})

describe('ProfilePage profile section', () => {
  it('sends only what changed, in the changed language, and keeps the portfolio up to date', async () => {
    const { calls, bodies, user } = await open(
      {},
      {
        [PATCH]: answer({
          headline: { fr: 'Développeuse', en: 'Developer' },
          location: null,
        }),
      },
    )

    await user.type(english(identity.headline), 'Developer')
    await user.clear(input(identity.location))
    expect(profileForm().getByRole('status')).toHaveTextContent(formTexts.dirty)
    await user.click(saveProfile())

    expect(await profileForm().findByText(formTexts.saved)).toBeInTheDocument()
    expect(writes(calls)).toEqual([PATCH])
    expect(bodies).toEqual([{ headline: { en: 'Developer' }, location: null }])
    expect(input(identity.location)).toHaveValue('')
    await waitFor(() => expect(beforeUnload()).toBe(false))
  })

  it('shows what the server kept', async () => {
    const { user } = await open({}, { [PATCH]: answer({ displayName: 'Grace' }) })

    await user.clear(displayName())
    await user.type(displayName(), '  Grace  ')
    await user.click(saveProfile())

    await profileForm().findByText(formTexts.saved)
    expect(displayName()).toHaveValue('Grace')
  })

  it('sends nothing when nothing changed', async () => {
    const { calls, user } = await open()

    await user.click(saveProfile())

    expect(profileForm().getByRole('status')).toHaveTextContent(formTexts.unchanged)
    expect(writes(calls)).toEqual([])
  })

  it.each([
    ['a blank name', () => displayName(), identity.displayNameRequired],
    ['a blank headline', () => french(identity.headline), identity.headlineRequired],
  ])('refuses %s before sending', async (_, field, message) => {
    const { calls, user } = await open()

    await user.clear(field())
    await user.type(field(), '   ')
    await user.click(saveProfile())

    expect(field()).toHaveFocus()
    expect(field()).toBeInvalid()
    expect(field()).toHaveAccessibleDescription(expect.stringContaining(message))
    expect(writes(calls)).toEqual([])

    await user.type(field(), 'a')
    expect(field()).not.toBeInvalid()
  })

  it('shows the limits, counts code points and refuses what is too long', async () => {
    const { calls, user } = await open()

    expect(displayName()).toHaveAccessibleDescription(
      expect.stringContaining(formTexts.counter(12, 80)),
    )
    for (const [field, max] of [
      [french(identity.headline), 160],
      [french(identity.bio), 600],
      [french(identity.about), 5000],
      [input(identity.location), 80],
      [input(identity.contactEmail), 254],
    ] as const) {
      expect(field).not.toHaveAttribute('maxlength')
      expect(field).toHaveAccessibleDescription(
        expect.stringContaining(formTexts.counter([...field.value].length, max)),
      )
    }

    paste(displayName(), '😀'.repeat(80))
    expect(displayName()).not.toBeInvalid()

    paste(displayName(), '😀'.repeat(85))
    expect(displayName()).toBeInvalid()
    expect(displayName()).toHaveAccessibleDescription(
      expect.stringContaining(formTexts.tooLong(5)),
    )
    await user.click(saveProfile())

    expect(displayName()).toHaveFocus()
    expect(writes(calls)).toEqual([])
  })

  it.each([
    ['displayName', () => displayName(), formTexts.refused],
    ['location', () => input(identity.location), formTexts.refused],
    ['contactEmail', () => input(identity.contactEmail), identity.contactEmailRefused],
  ])('puts a server error on %s', async (name, field, message) => {
    const { user } = await open({}, { [PATCH]: refusal(name) })

    await user.type(field(), 'ada@example.org')
    await user.click(saveProfile())

    await screen.findByText(message)
    expect(field()).toBeInvalid()
    expect(field()).toHaveFocus()
    expect(screen.queryByText('Refused by the server')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    await user.type(field(), 'y')
    expect(field()).not.toBeInvalid()
  })

  it('puts a server error on the language that was sent', async () => {
    const { user } = await open({}, { [PATCH]: refusal('bio') })

    await user.type(english(identity.bio), 'My bio')
    await user.click(saveProfile())

    await screen.findByText(formTexts.refused)
    expect(english(identity.bio)).toBeInvalid()
    expect(english(identity.bio)).toHaveFocus()
    expect(french(identity.bio)).not.toBeInvalid()
  })

  it.each([
    ['a network failure', offline, texts.apiErrors.network],
    ['a server error', status(500), texts.apiErrors.server],
    ['a rate limit', status(429, { 'Retry-After': '8' }), texts.apiErrors.rateLimited(8)],
    ['an unknown field', refusal('defaultLocale'), texts.apiErrors.unexpected],
    ['a field that was not sent', refusal('bio'), texts.apiErrors.unexpected],
    ['no field', refusal(), texts.apiErrors.unexpected],
  ])('keeps what was typed after %s', async (_, reply, message) => {
    const { replies, user } = await open({}, { [PATCH]: reply })

    await user.type(input(identity.location), ' 3')
    await user.click(saveProfile())

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(`${formTexts.notSaved} ${message}`)
    expect(profileForm().getByRole('alert')).toBe(alert)
    expect(input(identity.location)).toHaveValue('Lyon 3')
    expect(beforeUnload()).toBe(true)

    replies[PATCH] = answer({ location: 'Lyon 3' })
    await user.click(saveProfile())

    await profileForm().findByText(formTexts.saved)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it.each([
    ['a double click', () => userEvent.dblClick(saveProfile())],
    ['a double Enter', () => userEvent.type(input(identity.location), '{Enter}{Enter}')],
  ])('saves once on %s', async (_, submitTwice) => {
    const pending = deferred()
    const { calls, user } = await open({}, { [PATCH]: pending.reply })

    await user.type(input(identity.location), ' 3')
    await submitTwice()

    expect(writes(calls)).toEqual([PATCH])
    expect(saveProfile()).toBeEnabled()
    expect(saveProfile()).toHaveAttribute('aria-disabled', 'true')
    expect(profileForm().getByRole('status')).toHaveTextContent(formTexts.saving)

    await act(async () => pending.resolve(Response.json({ ...PROFILE, location: 'Lyon 3' })))
    expect(profileForm().getByRole('status')).toHaveTextContent(formTexts.saved)
    expect(saveProfile()).toHaveAttribute('aria-disabled', 'false')
  })

  it('keeps what was typed while saving', async () => {
    const pending = deferred()
    const { bodies, replies, user } = await open({}, { [PATCH]: pending.reply })

    await user.type(input(identity.location), ' 3')
    await user.click(saveProfile())
    await user.type(input(identity.location), 'e')
    await act(async () => pending.resolve(Response.json({ ...PROFILE, location: 'Lyon 3' })))

    expect(input(identity.location)).toHaveValue('Lyon 3e')
    expect(profileForm().getByRole('status')).toHaveTextContent(formTexts.dirty)

    replies[PATCH] = answer({ location: 'Lyon 3e' })
    await user.click(saveProfile())
    await profileForm().findByText(formTexts.saved)
    expect(bodies.at(-1)).toEqual({ location: 'Lyon 3e' })
  })
})

describe('ProfilePage availability section', () => {
  it('saves a choice with its optional date and duration', async () => {
    const stored = { lookingFor: 'internship', availableFrom: null, durationMonths: 6 } as const
    const { calls, bodies, user } = await open(
      {},
      { [PUT_AVAILABILITY]: answer({ availability: stored }) },
    )
    expect(screen.queryByLabelText(availability.duration)).not.toBeInTheDocument()

    await user.selectOptions(lookingFor(), availability.options.internship)
    expect(input(availability.availableFrom)).toHaveAccessibleDescription(availability.dateHint)
    await user.type(input(availability.duration), '6')
    await user.click(saveAvailabilityButton())

    await availabilityForm().findByText(formTexts.saved)
    expect(writes(calls)).toEqual([PUT_AVAILABILITY])
    expect(bodies).toEqual([stored])
  })

  it('clears the availability with the empty choice', async () => {
    const { calls, user } = await open(
      { availability: { lookingFor: 'job', availableFrom: '2027-03-01', durationMonths: 6 } },
      { [DELETE_AVAILABILITY]: answer() },
    )

    await user.selectOptions(lookingFor(), availability.nothing)
    await user.click(saveAvailabilityButton())

    await availabilityForm().findByText(formTexts.saved)
    expect(writes(calls)).toEqual([DELETE_AVAILABILITY])
    expect(lookingFor()).toHaveValue('')
  })

  it.each(['0', '61', '1.5', 'six', '-1'])('refuses %s months', async (months) => {
    const { calls, user } = await open()

    await user.selectOptions(lookingFor(), 'job')
    await user.type(input(availability.duration), months)
    await user.click(saveAvailabilityButton())

    expect(input(availability.duration)).toHaveFocus()
    expect(input(availability.duration)).toBeInvalid()
    expect(writes(calls)).toEqual([])
  })

  it.each(['1999-12-31', '2100-01-01'])('refuses the date %s', async (date) => {
    const { calls, user } = await open()

    await user.selectOptions(lookingFor(), 'job')
    paste(input(availability.availableFrom), date)
    await user.click(saveAvailabilityButton())

    expect(input(availability.availableFrom)).toHaveFocus()
    expect(screen.getByText(availability.dateRefused)).toBeInTheDocument()
    expect(writes(calls)).toEqual([])
  })

  it('refuses a half-typed date instead of sending none', async () => {
    const { calls, user } = await open({
      availability: { lookingFor: 'job', availableFrom: null, durationMonths: null },
    })
    Object.defineProperty(input(availability.availableFrom), 'validity', {
      value: { badInput: true },
    })

    await user.click(saveAvailabilityButton())

    expect(input(availability.availableFrom)).toHaveFocus()
    expect(screen.getByText(availability.dateIncomplete)).toBeInTheDocument()
    expect(writes(calls)).toEqual([])
  })

  it.each([
    ['availableFrom', () => input(availability.availableFrom), availability.dateRefused],
    ['durationMonths', () => input(availability.duration), availability.durationRefused],
    ['lookingFor', () => lookingFor(), formTexts.refused],
  ])('puts a server error on %s', async (name, field, message) => {
    const { user } = await open({}, { [PUT_AVAILABILITY]: refusal(name) })

    await user.selectOptions(lookingFor(), 'job')
    await user.click(saveAvailabilityButton())

    await screen.findByText(message)
    expect(field()).toBeInvalid()
    expect(field()).toHaveFocus()
  })

  it('fails on its own, without touching the other sections', async () => {
    const { user } = await open({}, { [PUT_AVAILABILITY]: status(500) })

    await user.selectOptions(lookingFor(), 'job')
    await user.click(saveAvailabilityButton())

    await availabilityForm().findByRole('alert')
    expect(lookingFor()).toHaveValue('job')
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(profileForm().getByRole('status')).toBeEmptyDOMElement()
  })
})

describe('ProfilePage links section', () => {
  it('adds a link and shows the address the server kept', async () => {
    const stored = { kind: 'website', label: 'Mon site', url: 'https://example.org/' } as const
    const { calls, bodies, user } = await open(
      {},
      { [PUT_LINKS]: answer({ links: [stored] }) },
    )

    await user.click(addLink())
    expect(linksForm().getByRole('combobox', { name: links.kind })).toHaveValue('website')
    expect(linksForm().getByRole('combobox', { name: links.kind })).toHaveFocus()
    await user.type(labelInputs()[0], 'Mon site')
    await user.type(addresses()[0], 'https://EXAMPLE.org')
    await user.click(saveLinksButton())

    await linksForm().findByText(formTexts.saved)
    expect(writes(calls)).toEqual([PUT_LINKS])
    expect(bodies).toEqual([{ links: [{ ...stored, url: 'https://EXAMPLE.org' }] }])
    expect(addresses()[0]).toHaveValue('https://example.org/')
  })

  it.each([
    ['an empty address', '', formTexts.addressErrors.empty],
    ['an incomplete address', 'example.org', formTexts.addressErrors.incomplete],
    ['an http address', 'http://example.org', formTexts.addressErrors.insecure],
    ['another scheme', 'javascript:alert(1)', formTexts.addressErrors.insecure],
    ['a username', 'https://ada@example.org', formTexts.addressErrors.credentials],
    ['a password', 'https://:secret@example.org', formTexts.addressErrors.credentials],
    [
      'an address too long once encoded',
      `https://example.org/${'é'.repeat(100)}`,
      links.encodedTooLong(500),
    ],
    ['an address too long', `https://example.org/${'a'.repeat(481)}`, formTexts.tooLong(1)],
  ])('explains why %s is refused, without a request', async (_, url, message) => {
    const { calls, user } = await open({ links: [TWO_LINKS[0]] })

    paste(addresses()[0], url)
    await user.click(saveLinksButton())

    expect(addresses()[0]).toHaveFocus()
    expect(addresses()[0]).toBeInvalid()
    expect(addresses()[0]).toHaveAccessibleDescription(expect.stringContaining(message))
    expect(writes(calls)).toEqual([])
  })

  it.each([
    ['a blank text', '  ', links.labelRequired],
    ['a text too long', 'a'.repeat(61), formTexts.tooLong(1)],
  ])('refuses %s', async (_, label, message) => {
    const { calls, user } = await open({ links: [TWO_LINKS[0]] })

    paste(labelInputs()[0], label)
    await user.click(saveLinksButton())

    expect(labelInputs()[0]).toHaveFocus()
    expect(labelInputs()[0]).toHaveAccessibleDescription(expect.stringContaining(message))
    expect(writes(calls)).toEqual([])
  })

  it('moves links with the keyboard, keeping the focus and announcing it', async () => {
    const third = { kind: 'other', label: 'CV', url: 'https://example.org/cv' } as const
    const { bodies, user } = await open(
      { links: [...TWO_LINKS, third] },
      { [PUT_LINKS]: answer({ links: [TWO_LINKS[1], third, TWO_LINKS[0]] }) },
    )
    expect(listButton(list.up, 'GitHub')).toBeDisabled()
    expect(listButton(list.down, 'CV')).toBeDisabled()

    listButton(list.down, 'GitHub').focus()
    await user.keyboard('{Enter}')

    expect(labels()).toEqual(['Blog', 'GitHub', 'CV'])
    expect(listButton(list.down, 'GitHub')).toHaveFocus()
    expect(screen.getByText(list.moved('GitHub', 2, 3))).toHaveAttribute('role', 'status')

    await user.keyboard(' ')

    expect(labels()).toEqual(['Blog', 'CV', 'GitHub'])
    expect(listButton(list.up, 'GitHub')).toHaveFocus()

    await user.click(saveLinksButton())
    await linksForm().findByText(formTexts.saved)
    expect(bodies).toEqual([{ links: [TWO_LINKS[1], third, TWO_LINKS[0]] }])

    await user.click(listButton(list.down, 'Blog'))
    expect(listButton(list.down, 'Blog')).toHaveFocus()
  })

  it('removes links, moving the focus to what is left', async () => {
    const third = { kind: 'other', label: 'CV', url: 'https://example.org/cv' } as const
    const { bodies, user } = await open(
      { links: [...TWO_LINKS, third] },
      { [PUT_LINKS]: answer() },
    )

    await user.click(listButton(list.remove, 'Blog'))
    expect(listButton(list.remove, 'CV')).toHaveFocus()
    expect(screen.getByText(list.removed('Blog', 2))).toBeInTheDocument()

    await user.keyboard('{Enter}')
    expect(listButton(list.remove, 'GitHub')).toHaveFocus()

    await user.keyboard('{Enter}')
    expect(addLink()).toHaveFocus()

    await user.click(saveLinksButton())
    await linksForm().findByText(formTexts.saved)
    expect(bodies).toEqual([{ links: [] }])
  })

  it('names a link without a text by its position', async () => {
    const { user } = await open({ links: [TWO_LINKS[0]] })

    await user.click(addLink())

    expect(listButton(list.up, links.position(2))).toBeEnabled()
    expect(listButton(list.remove, links.position(2))).toBeEnabled()
  })

  it('states the limit and stops at ten links', async () => {
    const { user } = await open({ links: Array.from({ length: 9 }, () => TWO_LINKS[0]) })
    expect(addLink()).toHaveAccessibleDescription(links.max(10))

    await user.click(addLink())

    expect(addLink()).toBeDisabled()
    expect(screen.getByText(links.max(10))).toBeVisible()
  })

  it('shows a server refusal on the whole list and keeps the links', async () => {
    const { user } = await open({ links: TWO_LINKS }, { [PUT_LINKS]: refusal('links') })

    await user.type(labelInputs()[1], '!')
    await user.click(saveLinksButton())

    expect(await screen.findByText(links.refused)).toHaveFocus()
    expect(labels()).toEqual(['GitHub', 'Blog!'])

    await user.type(labelInputs()[1], '?')
    expect(screen.queryByText(links.refused)).not.toBeInTheDocument()
  })

  it('keeps the links after a network failure', async () => {
    const { user } = await open({ links: TWO_LINKS }, { [PUT_LINKS]: offline })

    await user.click(listButton(list.remove, 'Blog'))
    await user.click(saveLinksButton())

    expect(await linksForm().findByRole('alert')).toHaveTextContent(texts.apiErrors.network)
    expect(labels()).toEqual(['GitHub'])
  })
})

describe('ProfilePage published notice', () => {
  const published: Reply = () => Response.json({ ...PORTFOLIO, status: 'published' })
  const saveButtons = () => [saveProfile(), saveAvailabilityButton(), saveLinksButton()]

  it('says that saving changes the online site', async () => {
    await open({}, { [PORTFOLIO_CALL]: published })

    const notice = screen.getByText(texts.profile.published, { exact: false })
    expect(notice).toHaveTextContent(PORTFOLIO.url)
    expect(notice).not.toHaveAttribute('role')
    for (const button of saveButtons()) {
      expect(button).toHaveAccessibleDescription(`${texts.profile.published} ${PORTFOLIO.url}`)
    }
  })

  it.each([
    ['a draft', portfolio],
    ['a suspended portfolio', () => Response.json({ ...PORTFOLIO, status: 'suspended' })],
  ])('says nothing for %s', async (_, reply) => {
    await open({}, { [PORTFOLIO_CALL]: reply })

    expect(
      screen.queryByText(texts.profile.published, { exact: false }),
    ).not.toBeInTheDocument()
    for (const button of saveButtons()) {
      expect(button).not.toHaveAttribute('aria-describedby')
    }
  })
})

describe('ProfilePage unsaved changes', () => {
  it('leaves without asking when nothing changed', async () => {
    const { address } = await open()
    expect(beforeUnload()).toBe(false)

    await goHome()

    expect(address()).toBe('/')
    expect(leaveDialog()).not.toBeInTheDocument()
  })

  it.each([
    ['the profile', (user: ReturnType<typeof userEvent.setup>) => user.type(displayName(), 'x')],
    [
      'the availability',
      (user: ReturnType<typeof userEvent.setup>) => user.selectOptions(lookingFor(), 'job'),
    ],
    ['the links', (user: ReturnType<typeof userEvent.setup>) => user.click(addLink())],
  ])('asks before leaving with changes in %s', async (_, edit) => {
    const { address, user } = await open()

    await edit(user)
    expect(beforeUnload()).toBe(true)
    await goHome()

    expect(leaveDialog()).toHaveAccessibleDescription(leave.description)
    expect(address()).toBe('/profile')
  })

  it('stays with the input, giving the focus back', async () => {
    const { address, user } = await open()
    await user.type(displayName(), ' B')

    await goHome()
    await user.click(screen.getByRole('button', { name: leave.stay }))
    await settle()

    expect(leaveDialog()).not.toBeInTheDocument()
    expect(address()).toBe('/profile')
    expect(displayName()).toHaveValue('Ada Lovelace B')
    expect(screen.getByRole('link', { name: texts.layout.home })).toHaveFocus()

    await goHome()
    await user.keyboard('{Escape}')
    await settle()

    expect(leaveDialog()).not.toBeInTheDocument()
    expect(address()).toBe('/profile')
  })

  it('leaves when confirmed, with the focus on the new page', async () => {
    const { address, user } = await open()
    await user.type(displayName(), ' B')

    await goHome()
    await user.click(screen.getByRole('button', { name: leave.confirm }))
    await settle()

    expect(address()).toBe('/')
    expect(screen.getByRole('main')).toHaveFocus()
    expect(beforeUnload()).toBe(false)
  })

  it('stops asking once the change is undone', async () => {
    const { address, user } = await open()
    await user.type(displayName(), 'x{Backspace}')

    await goHome()

    expect(address()).toBe('/')
  })

  it('asks before signing out, and signs out only when confirmed', async () => {
    const { address, calls, user } = await open({}, { [LOGOUT]: status(204) })
    await user.type(displayName(), ' B')
    const signOut = screen.getByRole('button', { name: texts.layout.signOut })

    await user.click(signOut)
    await user.click(screen.getByRole('button', { name: leave.stay }))
    await settle()

    expect(calls).not.toContain(LOGOUT)
    expect(signOut).toHaveFocus()
    expect(displayName()).toHaveValue('Ada Lovelace B')

    await user.click(signOut)
    await user.click(screen.getByRole('button', { name: leave.confirm }))

    await screen.findByRole('link', { name: texts.login.signIn })
    expect(address()).toBe('/login')
  })

  it('signs out at once when nothing changed', async () => {
    const { address, user } = await open({}, { [LOGOUT]: status(204) })

    await user.click(screen.getByRole('button', { name: texts.layout.signOut }))

    await screen.findByRole('link', { name: texts.login.signIn })
    expect(address()).toBe('/login')
  })

  it('does not hold back an expired session', async () => {
    const { address, user } = await open(
      {},
      { [PATCH]: status(401), [REFRESH]: status(401) },
    )
    await user.type(displayName(), ' B')

    await user.click(saveProfile())

    await screen.findByRole('link', { name: texts.login.signIn })
    expect(address()).toBe('/login?redirect=%2Fprofile')
    expect(leaveDialog()).not.toBeInTheDocument()
    await waitFor(() => expect(beforeUnload()).toBe(false))
  })
})

describe('ProfilePage default headline', () => {
  const headline = () => french(identity.headline)
  const wanted = () => headline().closest('[data-wanted]')
  const nextLink = (name: string) =>
    screen.findByRole('link', { name: texts.nextStep.next(name) })
  const homeLink = () => screen.queryByRole('link', { name: texts.nextStep.home })
  const saved = answer({ headline: { fr: 'Développeuse web', en: null } })

  async function writeHeadline(user: ReturnType<typeof userEvent.setup>) {
    await user.type(headline(), ' web')
    await user.click(saveProfile())
    await profileForm().findByText(formTexts.saved)
  }

  it('highlights the field until an own headline is saved, then leads on', async () => {
    const { user } = await open({}, { [PATCH]: saved })

    expect(wanted()).not.toBeNull()
    expect(headline()).toHaveAccessibleDescription(
      expect.stringContaining(identity.headlineWanted),
    )
    expect(highlighted()).toEqual([saveProfile()])
    expect(homeLink()).not.toBeInTheDocument()

    await writeHeadline(user)

    const link = await nextLink(texts.home.stepNames.path)
    expect(link).toHaveAttribute('href', '/path')
    expect(homeLink()).toHaveAttribute('href', '/')
    expect(highlighted()).toEqual([link])
    expect(wanted()).toBeNull()
    expect(headline()).toHaveAccessibleDescription(
      expect.stringContaining(identity.headlineHint),
    )
  })

  it('leads to the home page when only the publication is left', async () => {
    const { user } = await open(
      {},
      {
        [PATCH]: saved,
        'GET /api/portfolio/path-steps': () => Response.json([{}]),
        'GET /api/portfolio/skills': () => Response.json([{}]),
        'GET /api/portfolio/projects': () => Response.json([{ published: true }]),
      },
    )

    await writeHeadline(user)

    expect(await nextLink(texts.home.stepNames.publication)).toHaveAttribute('href', '/')
    expect(homeLink()).not.toBeInTheDocument()
  })

  it('does not highlight an own headline, and hides the next step while editing', async () => {
    const { user } = await open(
      {},
      {
        [PORTFOLIO_CALL]: () =>
          Response.json({ ...PORTFOLIO, headline: { fr: 'Développeuse' } }),
        [PATCH]: saved,
      },
    )
    expect(wanted()).toBeNull()
    expect(highlighted()).toEqual([])

    await writeHeadline(user)
    await nextLink(texts.home.stepNames.path)
    await user.type(headline(), '!')

    expect(homeLink()).not.toBeInTheDocument()
  })
})
