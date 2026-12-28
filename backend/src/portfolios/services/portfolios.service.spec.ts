import { IncompletePortfolioException } from '../../common/exceptions/portfolios/incomplete-portfolio.exception.js';
import { InvalidConfigException } from '../../common/exceptions/portfolios/invalid-config.exception.js';
import { InvalidUsernameException } from '../../common/exceptions/portfolios/invalid-username.exception.js';
import { OwnPortfolioSuspensionException } from '../../common/exceptions/portfolios/own-portfolio-suspension.exception.js';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { PortfolioSuspendedException } from '../../common/exceptions/portfolios/portfolio-suspended.exception.js';
import { ReservedUsernameException } from '../../common/exceptions/portfolios/reserved-username.exception.js';
import { UnavailableTemplateException } from '../../common/exceptions/templates/unavailable-template.exception.js';
import type { Template } from '../../templates/entities/template.entity.js';
import type { TemplatesService } from '../../templates/services/templates.service.js';
import type { User } from '../../users/entities/user.entity.js';
import type { Portfolio } from '../entities/portfolio.entity.js';
import type { PortfolioChanges } from '../persistence/portfolio.repository.js';
import { PortfoliosService } from './portfolios.service.js';

describe('PortfoliosService', () => {
  const account = { id: 7, plan: 'free' } as User;
  const findPublishedByUsername = vi.fn();
  const findByUserId = vi.fn();
  const usernameExists = vi.fn();
  const create = vi.fn();
  const getUsable = vi.fn();
  const updateByUserId = vi.fn();
  const updateById = vi.fn();
  const current = { id: 2, slug: 'signature' } as Template;
  const service = new PortfoliosService(
    {
      findPublishedByUsername,
      findPublishedAfter: vi.fn(),
      findContent: vi.fn(),
      findByUserId,
      usernameExists,
      create,
      updateByUserId,
      updateById,
      replaceLinks: vi.fn(),
    },
    { getUsable } as unknown as TemplatesService,
  );

  beforeEach(() => vi.resetAllMocks());

  it('returns a published portfolio', async () => {
    const portfolio = { username: 'firedrox' } as Portfolio;
    findPublishedByUsername.mockResolvedValue(portfolio);
    await expect(service.getPublished('firedrox')).resolves.toBe(portfolio);
  });

  it('refuses an unknown username', async () => {
    findPublishedByUsername.mockResolvedValue(null);
    await expect(service.getPublished('nobody')).rejects.toThrow('not found');
  });

  it.each(['admin', 'api', 'assets', 'www', 'Adrien', '../x', 'abc\n', ''])(
    'refuses %j without a query',
    async (username) => {
      await expect(service.getPublished(username)).rejects.toThrow('not found');
      expect(findPublishedByUsername).not.toHaveBeenCalled();
    },
  );

  it.each([
    [true, 'taken'],
    [false, 'available'],
  ])('reads a well-formed username from storage', async (exists, status) => {
    usernameExists.mockResolvedValue(exists);
    await expect(service.getUsernameStatus('firedrox')).resolves.toBe(status);
  });

  it.each([
    ['Adrien', 'invalid'],
    ['a'.repeat(200), 'invalid'],
    ['admin', 'reserved'],
  ])('answers %j without a query', async (username, status) => {
    await expect(service.getUsernameStatus(username)).resolves.toBe(status);
    expect(usernameExists).not.toHaveBeenCalled();
  });

  it('returns the portfolio of an account', async () => {
    const portfolio = { username: 'firedrox' } as Portfolio;
    findByUserId.mockResolvedValue(portfolio);
    await expect(service.getOwn(7)).resolves.toBe(portfolio);
    expect(findByUserId).toHaveBeenCalledWith(7);
  });

  it('refuses an account without a portfolio', async () => {
    findByUserId.mockResolvedValue(null);
    await expect(service.getOwn(7)).rejects.toThrow(PortfolioNotFoundException);
  });

  it('creates a draft for the account', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-26T10:00:00Z'));
    const portfolio = { username: 'ada' } as Portfolio;
    getUsable.mockResolvedValue({ id: 3 });
    findByUserId.mockResolvedValue(portfolio);
    await expect(service.create(account, 'ada', 'minimal')).resolves.toBe(
      portfolio,
    );
    expect(getUsable).toHaveBeenCalledWith('minimal', 'free');
    expect(create).toHaveBeenCalledWith(
      {
        userId: 7,
        username: 'ada',
        displayName: 'ada',
        templateId: 3,
        status: 'draft',
        defaultLocale: 'fr',
        headline: { fr: 'Bienvenue sur mon portfolio' },
        config: { version: 1 },
      },
      new Date('2026-12-26T10:00:00Z'),
    );
    vi.useRealTimers();
  });

  it.each([
    ['Ada', InvalidUsernameException],
    ['admin', ReservedUsernameException],
  ])('never creates the username %j', async (username, exception) => {
    await expect(service.create(account, username, 'minimal')).rejects.toThrow(
      exception,
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('creates nothing with an unavailable template', async () => {
    getUsable.mockRejectedValue(new UnavailableTemplateException());
    await expect(service.create(account, 'ada', 'nope')).rejects.toThrow(
      UnavailableTemplateException,
    );
    expect(create).not.toHaveBeenCalled();
  });

  describe('checkAppearance', () => {
    const complete = {
      version: 1,
      mode: 'dark',
      colors: { dark: { accent: '#12ab34' }, light: { bg: '#ffffff' } },
      fonts: { display: 'inter', text: 'dm-mono' },
      pages: { about: false, projects: true, contact: true },
      achievements: true,
    };

    it('keeps the stored appearance when nothing is sent', async () => {
      await expect(
        service.checkAppearance('free', {}, current),
      ).resolves.toEqual({
        template: null,
        config: null,
      });
      expect(getUsable).not.toHaveBeenCalled();
    });

    it('accepts a usable template and a complete config', async () => {
      const template = { id: 3, slug: 'minimal' };
      getUsable.mockResolvedValue(template);
      await expect(
        service.checkAppearance(
          'free',
          { template: 'minimal', config: complete },
          current,
        ),
      ).resolves.toEqual({ template, config: complete });
      expect(getUsable).toHaveBeenCalledWith('minimal', 'free');
    });

    it('refuses a template the plan cannot use', async () => {
      getUsable.mockRejectedValue(new UnavailableTemplateException());
      await expect(
        service.checkAppearance('free', { template: 'other' }, current),
      ).rejects.toThrow(UnavailableTemplateException);
    });

    it('accepts the current template even when it is withdrawn', async () => {
      getUsable.mockRejectedValue(new UnavailableTemplateException());
      await expect(
        service.checkAppearance('free', { template: 'signature' }, current),
      ).resolves.toEqual({ template: current, config: null });
      expect(getUsable).not.toHaveBeenCalled();
    });

    it.each([
      {},
      { version: 2 },
      { version: 1, unknown: true },
      { version: 1, mode: 'sepia' },
      { version: 1, colors: { dark: { accent: 'red;}' } } },
      { version: 1, colors: { dark: { accent: `#${'a'.repeat(20_000)}` } } },
      { version: 1, fonts: { display: 'comic' } },
      { version: 1, pages: { home: false } },
      { version: 1, achievements: 'yes' },
      { version: 1, extra: 'a'.repeat(4000) },
      {
        version: 1,
        extra: JSON.parse(
          `${'['.repeat(50_000)}${']'.repeat(50_000)}`,
        ) as unknown,
      },
    ])('refuses invalid settings without echoing them', async (config) => {
      const error = await service
        .checkAppearance('free', { config }, current)
        .catch((reason: unknown) => reason);
      expect(error).toBeInstanceOf(InvalidConfigException);
      expect((error as InvalidConfigException).getResponse()).toEqual({
        message: 'Invalid field',
        field: 'config',
      });
    });

    it('refuses more than 4000 characters before reading the schema', async () => {
      const read = vi.fn(() => 1);
      const config = {
        get version() {
          return read();
        },
        extra: 'a'.repeat(4000),
      };
      await expect(
        service.checkAppearance('free', { config }, current),
      ).rejects.toThrow(InvalidConfigException);
      expect(read).toHaveBeenCalledTimes(1);
    });
  });

  function portfolio(changes: Partial<Portfolio> = {}): Portfolio {
    return {
      id: 1,
      status: 'draft',
      displayName: 'Ada',
      headline: { fr: 'Bonjour' },
      defaultLocale: 'fr',
      templateId: 2,
      template: current,
      config: { version: 1 },
      firstPublishedAt: null,
      firstPublicationUndated: false,
      linkCopiedAt: null,
      ...changes,
    } as Portfolio;
  }

  function store(stored: Portfolio, locked = stored): PortfolioChanges[] {
    const written: PortfolioChanges[] = [];
    findByUserId.mockResolvedValue(stored);
    updateByUserId.mockImplementation(
      (_userId, change: (value: Portfolio) => PortfolioChanges) => {
        written.push(change(locked));
        return Promise.resolve(stored);
      },
    );
    return written;
  }

  describe('updateAppearance', () => {
    const config = { version: 1, mode: 'dark' };

    it('replaces the settings and leaves the template alone', async () => {
      const written = store(portfolio());
      await service.updateAppearance(account, { config });
      expect(written).toEqual([{ config }]);
      expect(updateByUserId).toHaveBeenCalledWith(7, expect.any(Function));
    });

    it('changes the template and leaves the settings alone', async () => {
      const written = store(portfolio());
      getUsable.mockResolvedValue({ id: 3, slug: 'minimal' });
      await service.updateAppearance(account, { template: 'minimal' });
      expect(written).toEqual([{ templateId: 3 }]);
    });

    it('does not write the current template again', async () => {
      const written = store(portfolio());
      await service.updateAppearance(account, { template: 'signature' });
      expect(written).toEqual([{}]);
      expect(getUsable).not.toHaveBeenCalled();
    });

    it('compares the template with the locked portfolio', async () => {
      const written = store(portfolio(), portfolio({ templateId: 3 }));
      await service.updateAppearance(account, { template: 'signature' });
      expect(written).toEqual([{ templateId: 2 }]);
    });

    it.each([
      { template: 'other', config },
      { template: 'signature', config: { version: 2 } },
    ])('writes nothing when %j is refused', async (request) => {
      store(portfolio());
      getUsable.mockRejectedValue(new UnavailableTemplateException());
      await expect(
        service.updateAppearance(account, request),
      ).rejects.toThrow();
      expect(updateByUserId).not.toHaveBeenCalled();
    });

    it('can be done while suspended', async () => {
      const written = store(portfolio({ status: 'suspended' }));
      await service.updateAppearance(account, { config });
      expect(written).toEqual([{ config }]);
    });

    it('refuses an account without a portfolio', async () => {
      findByUserId.mockResolvedValue(null);
      await expect(
        service.updateAppearance(account, { config }),
      ).rejects.toThrow(PortfolioNotFoundException);
      expect(updateByUserId).not.toHaveBeenCalled();
    });
  });

  describe('publication', () => {
    const first = new Date('2026-01-01T00:00:00Z');

    it('publishes a draft and dates the first publication', async () => {
      const written = store(portfolio());
      await service.publish(7);
      expect(written).toEqual([
        { status: 'published', firstPublishedAt: expect.any(Date) as Date },
      ]);
    });

    it('keeps the date of the first publication', async () => {
      const written = store(portfolio({ firstPublishedAt: first }));
      await service.publish(7);
      expect(written).toEqual([
        { status: 'published', firstPublishedAt: first },
      ]);
    });

    it.each([null, first])(
      'changes nothing on a portfolio published on %s',
      async (firstPublishedAt) => {
        const written = store(
          portfolio({
            status: 'published',
            firstPublishedAt,
            headline: {},
          }),
        );
        await service.publish(7);
        expect(written).toEqual([{}]);
      },
    );

    it.each([
      [{ displayName: '  ' }, ['displayName']],
      [{ headline: {} }, ['headline']],
      [{ headline: { fr: '   ' } }, ['headline']],
      [{ headline: { en: 'Hello' } }, ['headline']],
      [{ displayName: '', headline: {} }, ['displayName', 'headline']],
    ])('refuses to publish %j', async (changes, missing) => {
      store(portfolio(changes));
      const error = await service.publish(7).catch((reason: unknown) => reason);
      expect(error).toBeInstanceOf(IncompletePortfolioException);
      expect((error as IncompletePortfolioException).getResponse()).toEqual({
        message: 'Portfolio is not ready to be published',
        missing,
      });
    });

    it('only needs the headline of the default language', async () => {
      const written = store(
        portfolio({ defaultLocale: 'en', headline: { en: 'Hello' } }),
      );
      await service.publish(7);
      expect(written).toHaveLength(1);
    });

    it('unpublishes without touching the date', async () => {
      const written = store(
        portfolio({ status: 'published', firstPublishedAt: first }),
      );
      await service.unpublish(7);
      expect(written).toEqual([{ status: 'draft' }]);
    });

    it('remembers that a published portfolio has no date', async () => {
      const written = store(portfolio({ status: 'published' }));
      await service.unpublish(7);
      expect(written).toEqual([
        { status: 'draft', firstPublicationUndated: true },
      ]);
    });

    it('never dates a portfolio published before without a date', async () => {
      const written = store(portfolio({ firstPublicationUndated: true }));
      await service.publish(7);
      expect(written).toEqual([{ status: 'published' }]);
    });

    it('leaves a draft as it is', async () => {
      const written = store(portfolio());
      await service.unpublish(7);
      expect(written).toEqual([{}]);
    });

    it.each(['publish', 'unpublish'] as const)(
      'refuses to %s a suspended portfolio',
      async (action) => {
        const written = store(portfolio({ status: 'suspended' }));
        await expect(service[action](7)).rejects.toThrow(
          PortfolioSuspendedException,
        );
        expect(written).toEqual([]);
      },
    );

    it.each(['publish', 'unpublish'] as const)(
      'refuses to %s without a portfolio',
      async (action) => {
        updateByUserId.mockResolvedValue(null);
        await expect(service[action](7)).rejects.toThrow(
          PortfolioNotFoundException,
        );
      },
    );
  });

  describe('link copy', () => {
    it('dates the first copy of a published link', async () => {
      const written = store(portfolio({ status: 'published' }));
      await service.recordLinkCopy(7);
      expect(written).toEqual([{ linkCopiedAt: expect.any(Date) as Date }]);
      expect(updateByUserId).toHaveBeenCalledWith(7, expect.any(Function));
    });

    it('keeps the date of the first copy', async () => {
      const written = store(
        portfolio({
          status: 'published',
          linkCopiedAt: new Date('2026-01-01T00:00:00Z'),
        }),
      );
      await service.recordLinkCopy(7);
      expect(written).toEqual([{}]);
    });

    it.each(['draft', 'suspended'] as const)(
      'records nothing for a %s portfolio',
      async (status) => {
        const written = store(portfolio({ status }));
        await service.recordLinkCopy(7);
        expect(written).toEqual([{}]);
      },
    );

    it('refuses an account without a portfolio', async () => {
      updateByUserId.mockResolvedValue(null);
      await expect(service.recordLinkCopy(7)).rejects.toThrow(
        PortfolioNotFoundException,
      );
    });
  });

  describe('moderation', () => {
    const ADMIN = 9;

    function hold(stored: Portfolio): PortfolioChanges[] {
      const written: PortfolioChanges[] = [];
      type Decide = (value: Portfolio) => PortfolioChanges;
      const change = (decide: Decide) => {
        const changes = decide(stored);
        written.push(changes);
        return Promise.resolve(Object.assign(stored, changes));
      };
      updateById.mockImplementation((_id, decide: Decide) => change(decide));
      updateByUserId.mockImplementation((_id, decide: Decide) =>
        change(decide),
      );
      findByUserId.mockResolvedValue(stored);
      return written;
    }

    const owned = (changes: Partial<Portfolio> = {}) =>
      portfolio({ userId: 7, suspensionReason: null, ...changes });

    it.each(['draft', 'published'] as const)(
      'suspends a %s portfolio with the reason',
      async (status) => {
        const written = hold(owned({ status, firstPublishedAt: new Date() }));
        await expect(
          service.suspend(1, ADMIN, 'Phishing'),
        ).resolves.toMatchObject({ changed: true, previousReason: null });
        expect(written).toEqual([
          { status: 'suspended', suspensionReason: 'Phishing' },
        ]);
        expect(updateById).toHaveBeenCalledWith(1, expect.any(Function));
      },
    );

    it('replaces the reason of a suspended portfolio', async () => {
      const written = hold(
        owned({ status: 'suspended', suspensionReason: 'Phishing' }),
      );
      await expect(service.suspend(1, ADMIN, 'Malware')).resolves.toMatchObject(
        { changed: true },
      );
      expect(written).toEqual([
        { status: 'suspended', suspensionReason: 'Malware' },
      ]);
    });

    it('changes nothing when suspended with the same reason', async () => {
      const written = hold(
        owned({ status: 'suspended', suspensionReason: 'Phishing' }),
      );
      await expect(
        service.suspend(1, ADMIN, 'Phishing'),
      ).resolves.toMatchObject({ changed: false });
      expect(written).toEqual([{}]);
    });

    it('never suspends the portfolio of the administrator', async () => {
      const written = hold(owned({ userId: ADMIN }));
      await expect(service.suspend(1, ADMIN, 'Oops')).rejects.toThrow(
        OwnPortfolioSuspensionException,
      );
      expect(written).toEqual([]);
    });

    it('lifts a suspension back to a draft and gives the reason', async () => {
      const written = hold(
        owned({ status: 'suspended', suspensionReason: 'Phishing' }),
      );
      await expect(service.liftSuspension(1)).resolves.toMatchObject({
        changed: true,
        previousReason: 'Phishing',
      });
      expect(written).toEqual([{ status: 'draft', suspensionReason: null }]);
    });

    it.each(['draft', 'published'] as const)(
      'leaves a %s portfolio as it is when lifting',
      async (status) => {
        const written = hold(owned({ status }));
        await expect(service.liftSuspension(1)).resolves.toMatchObject({
          changed: false,
          portfolio: { status },
        });
        expect(written).toEqual([{}]);
      },
    );

    it.each([
      ['published without a date', 'published', null, true],
      ['never published', 'draft', null, false],
    ] as const)(
      'keeps the first publication rule for a portfolio %s',
      async (_, status, firstPublishedAt, undated) => {
        const stored = owned({ status, firstPublishedAt });
        hold(stored);
        await service.suspend(1, ADMIN, 'Phishing');
        await service.liftSuspension(1);
        await service.publish(7);
        expect(stored.status).toBe('published');
        expect(stored.firstPublishedAt === null).toBe(undated);
      },
    );

    it.each([
      ['suspend', () => service.suspend(1, ADMIN, 'Phishing')],
      ['lift', () => service.liftSuspension(1)],
    ])('refuses to %s an unknown portfolio', async (_, act) => {
      updateById.mockResolvedValue(null);
      await expect(act()).rejects.toThrow(PortfolioNotFoundException);
    });
  });
});
