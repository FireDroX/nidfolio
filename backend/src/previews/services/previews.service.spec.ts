import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import type { User } from '../../users/entities/user.entity.js';
import { PreviewStore } from './preview-store.service.js';
import { PreviewsService } from './previews.service.js';

describe('PreviewsService', () => {
  const account = { id: 7, plan: 'free' } as User;
  const stored = {
    id: 3,
    status: 'draft',
    config: { version: 1 },
    template: { slug: 'signature' },
  } as unknown as Portfolio;
  const getOwn = vi.fn();
  const findOwn = vi.fn();
  const checkAppearance = vi.fn();
  let store: PreviewStore;
  let service: PreviewsService;

  beforeEach(() => {
    vi.resetAllMocks();
    getOwn.mockResolvedValue(stored);
    findOwn.mockResolvedValue(stored);
    checkAppearance.mockResolvedValue({ template: null, config: null });
    store = new PreviewStore();
    service = new PreviewsService(store, {
      getOwn,
      findOwn,
      checkAppearance,
    } as unknown as PortfoliosService);
  });

  it('refuses a suspended portfolio without storing anything', async () => {
    getOwn.mockResolvedValue({ ...stored, status: 'suspended' });
    const create = vi.spyOn(store, 'create');
    await expect(service.create(account, {})).rejects.toThrow(
      PortfolioNotFoundException,
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('drops a preview created while the portfolio was being suspended', async () => {
    getOwn
      .mockResolvedValueOnce(stored)
      .mockResolvedValueOnce({ ...stored, status: 'suspended' });
    const create = vi.spyOn(store, 'create');
    await expect(service.create(account, {})).rejects.toThrow(
      PortfolioNotFoundException,
    );
    const { token } = create.mock.results[0].value as { token: string };
    expect(store.get(token)).toBeUndefined();
  });

  it('revokes every preview of an account, and only those', async () => {
    const first = await service.create(account, {});
    const second = await service.create(account, {});
    const other = await service.create({ ...account, id: 8 }, {});
    service.revoke(account.id);
    await expect(service.find(first.token)).resolves.toBeNull();
    await expect(service.find(second.token)).resolves.toBeNull();
    await expect(service.find(other.token)).resolves.not.toBeNull();
  });

  it('checks the appearance against the current template', async () => {
    await service.create(account, { template: 'signature' });
    expect(checkAppearance).toHaveBeenCalledWith(
      'free',
      { template: 'signature' },
      stored.template,
    );
  });

  it('stores nothing when the appearance is refused', async () => {
    checkAppearance.mockRejectedValue(new Error('refused'));
    const create = vi.spyOn(store, 'create');
    await expect(service.create(account, {})).rejects.toThrow('refused');
    expect(create).not.toHaveBeenCalled();
  });

  it('applies the appearance to a copy of the portfolio', async () => {
    checkAppearance.mockResolvedValue({
      template: { slug: 'minimal' },
      config: { version: 1, mode: 'dark' },
    });
    const { token } = await service.create(account, { template: 'minimal' });
    const found = await service.find(token);
    expect(findOwn).toHaveBeenCalledWith(7);
    expect(found!.portfolio.template.slug).toBe('minimal');
    expect(found!.portfolio.config).toEqual({ version: 1, mode: 'dark' });
    expect(stored.template.slug).toBe('signature');
    expect(stored.config).toEqual({ version: 1 });
  });

  it('reads the current settings when none were sent', async () => {
    const { token } = await service.create(account, {});
    findOwn.mockResolvedValue({ ...stored, config: { version: 1, a: 2 } });
    expect((await service.find(token))!.portfolio.config).toEqual({
      version: 1,
      a: 2,
    });
  });

  it('does not look up a malformed token', async () => {
    const get = vi.spyOn(store, 'get');
    for (const token of ['', 'short', 'a'.repeat(44), `${'a'.repeat(42)}.`]) {
      await expect(service.find(token)).resolves.toBeNull();
    }
    expect(get).not.toHaveBeenCalled();
    expect(findOwn).not.toHaveBeenCalled();
  });

  it.each([
    ['a deleted account', null],
    ['a suspended portfolio', { ...stored, status: 'suspended' }],
  ])('drops the preview and its projects for %s', async (_case, current) => {
    const { token } = await service.create(account, {});
    const id = store
      .syncProjects(token, ['abcdefgh12345678'])!
      .get('abcdefgh12345678')!;
    await expect(service.findProject(id)).resolves.toEqual({
      portfolioId: 3,
      publicId: 'abcdefgh12345678',
    });
    findOwn.mockResolvedValue(current);
    await expect(service.findProject(id)).resolves.toBeNull();
    expect(store.get(token)).toBeUndefined();
    expect(store.getProject(id)).toBeUndefined();
  });
});
