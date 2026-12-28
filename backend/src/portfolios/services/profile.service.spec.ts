import { BlankDisplayNameException } from '../../common/exceptions/portfolios/blank-display-name.exception.js';
import { InvalidAvailabilityDateException } from '../../common/exceptions/portfolios/invalid-availability-date.exception.js';
import { InvalidContactEmailException } from '../../common/exceptions/portfolios/invalid-contact-email.exception.js';
import { InvalidLinkException } from '../../common/exceptions/portfolios/invalid-link.exception.js';
import { MissingHeadlineException } from '../../common/exceptions/portfolios/missing-headline.exception.js';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import type { UpdateProfileDto } from '../dto/update-profile.dto.js';
import type { Portfolio } from '../entities/portfolio.entity.js';
import type {
  PortfolioRepository,
  ProfileChanges,
} from '../persistence/portfolio.repository.js';
import { LINK_URL_MAX_LENGTH } from '../profile.constants.js';
import { ProfileService } from './profile.service.js';

describe('ProfileService', () => {
  const findByUserId = vi.fn();
  const findContent = vi.fn();
  const updateByUserId = vi.fn();
  const replaceLinks = vi.fn();
  const service = new ProfileService({
    findByUserId,
    findContent,
    updateByUserId,
    replaceLinks,
  } as unknown as PortfolioRepository);

  let stored: Portfolio;
  let written: ProfileChanges | null;

  beforeEach(() => {
    vi.resetAllMocks();
    stored = {
      id: 3,
      displayName: 'Ada',
      headline: { fr: 'Bonjour', en: 'Hello' },
      bio: { fr: 'Ma bio', en: 'My bio' },
      about: null,
      defaultLocale: 'fr',
    } as Portfolio;
    written = null;
    findContent.mockResolvedValue({ links: [] });
    updateByUserId.mockImplementation(
      (_userId, change: (portfolio: Portfolio) => ProfileChanges) => {
        written = change(stored);
        return Promise.resolve({ ...stored, ...written });
      },
    );
    replaceLinks.mockResolvedValue({ id: 3 });
  });

  async function update(changes: UpdateProfileDto) {
    await service.update(7, changes);
    return written;
  }

  it.each([
    ['reading', () => service.get(7)],
    ['updating', () => service.update(7, { location: 'Lyon' })],
    ['setting availability', () => service.clearAvailability(7)],
    ['replacing links', () => service.replaceLinks(7, [])],
  ])('reports a missing portfolio when %s', async (_label, call) => {
    findByUserId.mockResolvedValue(null);
    updateByUserId.mockResolvedValue(null);
    replaceLinks.mockResolvedValue(null);
    await expect(call()).rejects.toThrow(PortfolioNotFoundException);
    expect(findContent).not.toHaveBeenCalled();
  });

  it('returns the portfolio with its links', async () => {
    const links = [{ label: 'GitHub' }];
    findByUserId.mockResolvedValue(stored);
    findContent.mockResolvedValue({ links });
    await expect(service.get(7)).resolves.toEqual({ portfolio: stored, links });
    expect(findByUserId).toHaveBeenCalledWith(7);
    expect(findContent).toHaveBeenCalledWith(3);
  });

  describe('profile', () => {
    it('only changes what is sent, language by language', async () => {
      await expect(update({ bio: { fr: ' Nouvelle ' } })).resolves.toEqual({
        bio: { fr: 'Nouvelle', en: 'My bio' },
      });
    });

    it('removes a cleared language', async () => {
      await expect(update({ bio: { en: '  ' } })).resolves.toEqual({
        bio: { fr: 'Ma bio' },
      });
      await expect(update({ headline: { en: null } })).resolves.toEqual({
        headline: { fr: 'Bonjour' },
      });
    });

    it('stores null for a text with no language left', async () => {
      await expect(
        update({ bio: { fr: null, en: '' }, about: { fr: ' ' } }),
      ).resolves.toEqual({ bio: null, about: null });
    });

    it('cleans single texts and clears the blank ones', async () => {
      await expect(
        update({
          displayName: ' Grace ',
          location: '  ',
          contactEmail: ' grace@example.org ',
        }),
      ).resolves.toEqual({
        displayName: 'Grace',
        location: null,
        contactEmail: 'grace@example.org',
      });
      await expect(
        update({ location: null, contactEmail: '' }),
      ).resolves.toEqual({ location: null, contactEmail: null });
    });

    it('refuses a blank name', async () => {
      await expect(update({ displayName: ' \n ' })).rejects.toThrow(
        BlankDisplayNameException,
      );
    });

    it.each<[string, UpdateProfileDto]>([
      ['clearing it', { headline: { fr: null } }],
      ['blanking it', { headline: { fr: '  ' } }],
      [
        'changing to a language without it',
        { headline: { en: null }, defaultLocale: 'en' },
      ],
    ])(
      'refuses to leave no default headline by %s',
      async (_label, changes) => {
        await expect(update(changes)).rejects.toThrow(MissingHeadlineException);
      },
    );

    it('refuses a default language that has no headline', async () => {
      stored.headline = { fr: 'Bonjour' };
      await expect(update({ defaultLocale: 'en' })).rejects.toThrow(
        MissingHeadlineException,
      );
    });

    it('changes the default language along with its headline', async () => {
      stored.headline = { fr: 'Bonjour' };
      await expect(
        update({ defaultLocale: 'en', headline: { en: 'Hello', fr: null } }),
      ).resolves.toEqual({ defaultLocale: 'en', headline: { en: 'Hello' } });
    });

    it.each([
      'ada@example.org',
      'Ada.Lovelace+jobs@mail.example.co.uk',
      'a_b-c@x-y.fr',
      '1@example.xn--p1ai',
    ])('accepts the address %j', async (contactEmail) => {
      await expect(update({ contactEmail })).resolves.toEqual({ contactEmail });
    });

    it.each([
      'ada',
      'ada@',
      '@example.org',
      'ada@localhost',
      'ada@example.o',
      'ada@-example.org',
      'ada@example-.org',
      'ada@example..org',
      'ada@192.168.0.1',
      'ada lovelace@example.org',
      'ada@@example.org',
      'ada?subject=x@example.org',
      'ada@example.org?cc=eve@example.org',
      'ada&b@example.org',
      'ada%40@example.org',
      'été@example.org',
      '<script>alert(1)</script>@example.org',
    ])('refuses the address %j', async (contactEmail) => {
      await expect(update({ contactEmail })).rejects.toThrow(
        InvalidContactEmailException,
      );
    });
  });

  describe('availability', () => {
    it('stores what is absent as null', async () => {
      await service.setAvailability(7, { lookingFor: 'job' });
      expect(written).toEqual({
        lookingFor: 'job',
        availableFrom: null,
        durationMonths: null,
      });
    });

    it.each(['2027-03-01', '2028-02-29', '2000-01-01', '2099-12-31'])(
      'accepts the date %s',
      async (availableFrom) => {
        await service.setAvailability(7, {
          lookingFor: 'internship',
          availableFrom,
          durationMonths: 6,
        });
        expect(written).toEqual({
          lookingFor: 'internship',
          availableFrom,
          durationMonths: 6,
        });
      },
    );

    it.each([
      '2027-02-30',
      '2027-02-29',
      '2027-13-01',
      '2027-00-10',
      '2027-04-31',
      '2027-04-00',
      '1999-12-31',
      '2100-01-01',
      '2027-4-1',
      '01/04/2027',
      '2027-04-01T00:00:00Z',
      ' 2027-04-01',
      '2027-04-01\n',
      '',
    ])('refuses the date %j', async (availableFrom) => {
      await expect(
        service.setAvailability(7, { lookingFor: 'job', availableFrom }),
      ).rejects.toThrow(InvalidAvailabilityDateException);
      expect(updateByUserId).not.toHaveBeenCalled();
    });

    it('clears the three fields', async () => {
      await service.clearAvailability(7);
      expect(written).toEqual({
        lookingFor: null,
        availableFrom: null,
        durationMonths: null,
      });
    });
  });

  describe('links', () => {
    const link = (url: string, label = 'Site') => ({
      kind: 'website' as const,
      label,
      url,
    });

    it.each([
      ['https://example.org/a?b=1#c', 'https://example.org/a?b=1#c'],
      ['https://example.org', 'https://example.org/'],
      ['  HTTPS://Example.ORG/Path ', 'https://example.org/Path'],
      ['https:example.com', 'https://example.com/'],
      ['https://example.org/é <b>', 'https://example.org/%C3%A9%20%3Cb%3E'],
    ])('stores %j as %j', async (url, href) => {
      await service.replaceLinks(7, [link(url, ' Mon site ')]);
      expect(replaceLinks).toHaveBeenCalledWith(7, [link(href, 'Mon site')]);
    });

    it.each([
      'javascript:alert(1)',
      'http://example.org',
      'data:text/html,x',
      'mailto:ada@example.org',
      'https://ada@example.org',
      'https://ada:secret@example.org',
      'https://:secret@example.org',
      'https://',
      'example.org',
      '//example.org',
      '   ',
      `https://example.org/${'é'.repeat(100)}`,
    ])('refuses the address %j', async (url) => {
      await expect(service.replaceLinks(7, [link(url)])).rejects.toThrow(
        InvalidLinkException,
      );
      expect(replaceLinks).not.toHaveBeenCalled();
    });

    it('accepts an address of the longest length once normalised', async () => {
      const url = 'https://example.org/'.padEnd(LINK_URL_MAX_LENGTH, 'a');
      await service.replaceLinks(7, [link(url)]);
      expect(replaceLinks).toHaveBeenCalledWith(7, [link(url)]);
      await expect(service.replaceLinks(7, [link(`${url}a`)])).rejects.toThrow(
        InvalidLinkException,
      );
    });

    it('refuses a blank label', async () => {
      await expect(
        service.replaceLinks(7, [link('https://example.org', '  ')]),
      ).rejects.toThrow(InvalidLinkException);
      expect(replaceLinks).not.toHaveBeenCalled();
    });
  });
});
