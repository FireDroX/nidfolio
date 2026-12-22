import { InvalidConfigException } from '../../common/exceptions/portfolios/invalid-config.exception.js';
import { InvalidUsernameException } from '../../common/exceptions/portfolios/invalid-username.exception.js';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { ReservedUsernameException } from '../../common/exceptions/portfolios/reserved-username.exception.js';
import { UnavailableTemplateException } from '../../common/exceptions/templates/unavailable-template.exception.js';
import type { TemplatesService } from '../../templates/services/templates.service.js';
import type { User } from '../../users/entities/user.entity.js';
import type { Portfolio } from '../entities/portfolio.entity.js';
import { PortfoliosService } from './portfolios.service.js';

describe('PortfoliosService', () => {
  const account = { id: 7, plan: 'free' } as User;
  const findPublishedByUsername = vi.fn();
  const findByUserId = vi.fn();
  const usernameExists = vi.fn();
  const create = vi.fn();
  const getUsable = vi.fn();
  const service = new PortfoliosService(
    {
      findPublishedByUsername,
      findContent: vi.fn(),
      findByUserId,
      usernameExists,
      create,
      updateByUserId: vi.fn(),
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
    const portfolio = { username: 'ada' } as Portfolio;
    getUsable.mockResolvedValue({ id: 3 });
    findByUserId.mockResolvedValue(portfolio);
    await expect(service.create(account, 'ada', 'minimal')).resolves.toBe(
      portfolio,
    );
    expect(getUsable).toHaveBeenCalledWith('minimal', 'free');
    expect(create).toHaveBeenCalledWith({
      userId: 7,
      username: 'ada',
      displayName: 'ada',
      templateId: 3,
      status: 'draft',
      defaultLocale: 'fr',
      headline: { fr: 'Bienvenue sur mon portfolio' },
      config: { version: 1 },
    });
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
      await expect(service.checkAppearance('free', {})).resolves.toEqual({
        template: null,
        config: null,
      });
      expect(getUsable).not.toHaveBeenCalled();
    });

    it('accepts a usable template and a complete config', async () => {
      const template = { id: 3, slug: 'minimal' };
      getUsable.mockResolvedValue(template);
      await expect(
        service.checkAppearance('free', {
          template: 'minimal',
          config: complete,
        }),
      ).resolves.toEqual({ template, config: complete });
      expect(getUsable).toHaveBeenCalledWith('minimal', 'free');
    });

    it('refuses a template the plan cannot use', async () => {
      getUsable.mockRejectedValue(new UnavailableTemplateException());
      await expect(
        service.checkAppearance('free', { template: 'other' }),
      ).rejects.toThrow(UnavailableTemplateException);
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
    ])('refuses invalid settings without echoing them', async (config) => {
      const error = await service
        .checkAppearance('free', { config })
        .catch((reason: unknown) => reason);
      expect(error).toBeInstanceOf(InvalidConfigException);
      expect((error as InvalidConfigException).getResponse()).toEqual({
        message: 'Invalid field',
        field: 'config',
      });
    });
  });
});
