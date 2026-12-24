import { Logger } from '@nestjs/common';
import type { MockInstance } from 'vitest';
import { Readable } from 'node:stream';
import { MemoryStorage } from '../../../test/support/memory-storage.js';
import { picture } from '../../../test/support/images.js';
import { ImageServiceBusyException } from '../../common/exceptions/images/image-service-busy.exception.js';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { PageNotFoundException } from '../../common/exceptions/rendering/page-not-found.exception.js';
import { StorageUnavailableException } from '../../common/exceptions/storage/storage-unavailable.exception.js';
import { MAX_IMAGE_BYTES } from '../../images/images.constants.js';
import { ShareImageEncoderService } from '../../images/services/share-image-encoder.service.js';
import { TextOutlinerService } from '../../images/services/text-outliner.service.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { Project } from '../../projects/entities/project.entity.js';
import {
  SHARE_CACHE_BYTES,
  SHARE_PICTURE_TIMEOUT_MS,
} from '../rendering.constants.js';
import type { Theme } from '../theme/theme.interface.js';
import { type ShareImage, ShareImagesService } from './share-images.service.js';

const PALETTE = {
  bg: '#000000',
  surface: '#111111',
  ink: '#eeeeee',
  muted: '#999999',
  accent: '#ff0000',
};
const THEME: Theme = {
  name: 'Theme',
  mode: 'dark',
  colors: { dark: PALETTE, light: PALETTE },
  fonts: { display: 'urbanist', text: 'inter' },
};
const AVATAR = 'portfolios/1/avatar-0a.png';
const PORTFOLIO = {
  id: 1,
  username: 'firedrox',
  displayName: 'Adrien',
  headline: { fr: 'Développeur', en: 'Developer' },
  defaultLocale: 'fr',
  avatarKey: AVATAR,
  config: { version: 1 },
  template: { slug: 'signature' },
} as unknown as Portfolio;
const PROJECT = {
  slug: 'game',
  name: 'Game',
  description: { fr: 'Jeu' },
  imageKey: null,
} as unknown as Project;
const REQUEST = { username: 'firedrox', projectSlug: null, lang: null };

function setUp(encoder?: Pick<ShareImageEncoderService, 'encode'>) {
  const storage = new MemoryStorage();
  const portfolios = {
    getPublished: vi.fn(() => Promise.resolve(PORTFOLIO)),
  };
  const projects = { findPublished: vi.fn(() => Promise.resolve([PROJECT])) };
  const service = new ShareImagesService(
    { site: new URL('http://site.localhost') } as never,
    portfolios as never,
    projects as never,
    { getTheme: () => THEME } as never,
    (encoder ??
      new ShareImageEncoderService(
        new TextOutlinerService(),
      )) as ShareImageEncoderService,
    storage,
  );
  return { service, storage, portfolios, projects };
}

function share(version: string, key: string | null = null): ShareImage {
  return {
    version,
    card: {
      title: version,
      fallbackTitle: 'firedrox',
      subtitle: null,
      author: null,
      address: 'site.localhost/firedrox',
      colors: PALETTE,
      fonts: THEME.fonts,
      picture: key === null ? null : { key, shape: 'circle' },
    },
  };
}

function fakeEncoder(bytes = 10) {
  return { encode: vi.fn(() => Promise.resolve(Buffer.alloc(bytes))) };
}

describe('ShareImagesService', () => {
  let warn: MockInstance<Logger['warn']>;

  beforeEach(() => {
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
    vi.useRealTimers();
  });

  describe('find', () => {
    it('describes the page in the requested language without drawing it', async () => {
      const encoder = fakeEncoder();
      const { service } = setUp(encoder);

      const french = await service.find(REQUEST);
      const english = await service.find({ ...REQUEST, lang: 'en' });
      const project = await service.find({ ...REQUEST, projectSlug: 'game' });

      expect(french.card.subtitle).toBe('Développeur');
      expect(english.card.subtitle).toBe('Developer');
      expect((await service.find({ ...REQUEST, lang: 'de' })).version).toBe(
        french.version,
      );
      expect(project.card).toMatchObject({ title: 'Game', author: 'Adrien' });
      expect(encoder.encode).not.toHaveBeenCalled();
    });

    it('lets the refusal of an unpublished portfolio through', async () => {
      const { service, portfolios } = setUp(fakeEncoder());
      portfolios.getPublished.mockRejectedValue(
        new PortfolioNotFoundException(),
      );

      await expect(service.find(REQUEST)).rejects.toThrow(
        PortfolioNotFoundException,
      );
    });

    it('finds no unknown or hidden project', async () => {
      const { service, portfolios } = setUp(fakeEncoder());

      await expect(
        service.find({ ...REQUEST, projectSlug: 'unknown' }),
      ).rejects.toThrow(PageNotFoundException);

      portfolios.getPublished.mockResolvedValue({
        ...PORTFOLIO,
        config: { version: 1, pages: { projects: false } },
      });
      await expect(
        service.find({ ...REQUEST, projectSlug: 'game' }),
      ).rejects.toThrow(PageNotFoundException);
    });
  });

  describe('get', () => {
    it('draws an image once for simultaneous and later requests', async () => {
      const encoder = fakeEncoder();
      const { service } = setUp(encoder);

      const images = await Promise.all(
        [1, 2, 3].map(() => service.get(share('a'))),
      );

      expect(new Set(images).size).toBe(1);
      await expect(service.get(share('a'))).resolves.toBe(images[0]);
      expect(encoder.encode).toHaveBeenCalledTimes(1);
      await service.get(share('b'));
      expect(encoder.encode).toHaveBeenCalledTimes(2);
    });

    it('keeps a bounded number of bytes, the latest used first', async () => {
      const encoder = fakeEncoder(SHARE_CACHE_BYTES / 3);
      const { service } = setUp(encoder);
      const drawn = async (version: string) => {
        const before = encoder.encode.mock.calls.length;
        await service.get(share(version));
        return encoder.encode.mock.calls.length > before;
      };

      for (const version of ['a', 'b', 'c']) {
        await drawn(version);
      }
      await expect(drawn('a')).resolves.toBe(false);
      await expect(drawn('d')).resolves.toBe(true);
      await expect(drawn('a')).resolves.toBe(false);
      await expect(drawn('c')).resolves.toBe(false);
      await expect(drawn('b')).resolves.toBe(true);
    });

    it('does not keep an image larger than the cache', async () => {
      const encoder = fakeEncoder(SHARE_CACHE_BYTES + 1);
      const { service } = setUp(encoder);

      await service.get(share('a'));
      await service.get(share('a'));

      expect(encoder.encode).toHaveBeenCalledTimes(2);
    });

    it('never keeps a failure', async () => {
      const encoder = fakeEncoder();
      encoder.encode.mockRejectedValueOnce(new Error('broken'));
      const { service } = setUp(encoder);

      const attempts = await Promise.allSettled([
        service.get(share('a')),
        service.get(share('a')),
      ]);

      expect(attempts.map(({ status }) => status)).toEqual([
        'rejected',
        'rejected',
      ]);
      await expect(service.get(share('a'))).resolves.toHaveLength(10);
      expect(encoder.encode).toHaveBeenCalledTimes(2);
    });

    it('answers 503 once too many images are waiting', async () => {
      const { service } = setUp();

      const results = await Promise.allSettled(
        Array.from({ length: 24 }, (_, index) =>
          service.get(share(`image-${index}`)),
        ),
      );
      const refused = results.filter((result) => result.status === 'rejected');

      expect(refused).toHaveLength(3);
      for (const { reason } of refused) {
        expect(reason).toBeInstanceOf(ImageServiceBusyException);
        expect((reason as ImageServiceBusyException).getStatus()).toBe(503);
      }
      await expect(service.get(share('image-23'))).resolves.toBeInstanceOf(
        Buffer,
      );
    });

    it('puts the stored picture on the image', async () => {
      const { service, storage } = setUp();
      await storage.upload(AVATAR, await picture('png'), 'image/png');

      const image = await service.get(share('a', AVATAR));
      const without = await service.get({ ...share('a'), version: 'b' });

      expect(image.equals(without)).toBe(false);
      expect(warn).not.toHaveBeenCalled();
    });

    it.each([
      ['is missing', AVATAR, null],
      ['is broken', AVATAR, Buffer.from('broken')],
      ['is too heavy', AVATAR, Buffer.alloc(MAX_IMAGE_BYTES + 1)],
      ['has an unexpected name', 'portfolios/1/index.html', Buffer.from('a')],
    ])('draws without a picture that %s', async (_, key, content) => {
      const { service, storage } = setUp();
      if (content) {
        await storage.upload(key, content, 'image/png');
      }

      const image = await service.get(share('a', key));
      const without = await service.get({ ...share('a'), version: 'b' });

      expect(image.equals(without)).toBe(true);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0][0])).not.toContain(key);
    });

    it('fails when the storage does', async () => {
      const { service, storage } = setUp();
      vi.spyOn(storage, 'openStream').mockRejectedValue(
        new StorageUnavailableException(),
      );

      await expect(service.get(share('a', AVATAR))).rejects.toThrow(
        StorageUnavailableException,
      );
    });

    it('gives up on a picture that never arrives and closes it', async () => {
      const { service, storage } = setUp();
      const stalled = new Readable({ read() {} });
      const opened = Promise.withResolvers<void>();
      vi.spyOn(storage, 'openStream').mockImplementation(() => {
        opened.resolve();
        return Promise.resolve(stalled);
      });
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

      const failure = expect(service.get(share('a', AVATAR))).rejects.toThrow(
        StorageUnavailableException,
      );
      await opened.promise;
      await vi.advanceTimersByTimeAsync(SHARE_PICTURE_TIMEOUT_MS);

      await failure;
      expect(stalled.destroyed).toBe(true);
    });
  });
});
