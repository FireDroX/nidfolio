import type { Portfolio } from '../entities/portfolio.entity.js';
import { PortfoliosService } from './portfolios.service.js';

describe('PortfoliosService', () => {
  const findPublishedByUsername = vi.fn();
  const service = new PortfoliosService({
    findPublishedByUsername,
    findContent: vi.fn(),
  });

  beforeEach(() => findPublishedByUsername.mockReset());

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
});
