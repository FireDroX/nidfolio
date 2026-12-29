import { Inject, Injectable } from '@nestjs/common';
import type { Readable } from 'node:stream';
import { PageNotFoundException } from '../../common/exceptions/rendering/page-not-found.exception.js';
import { StorageUnavailableException } from '../../common/exceptions/storage/storage-unavailable.exception.js';
import { MAX_IMAGE_BYTES } from '../../images/images.constants.js';
import { ShareImageEncoderService } from '../../images/services/share-image-encoder.service.js';
import type { ShareCard } from '../../images/share-card.interface.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import type { Project } from '../../projects/entities/project.entity.js';
import { ProjectsService } from '../../projects/services/projects.service.js';
import type { StorageService } from '../../storage/services/storage.service.js';
import { withTimeLimit } from '../../storage/with-time-limit.js';
import { TemplateRegistryService } from '../../templates/services/template-registry.service.js';
import {
  shareCardVersion,
  toProductShareCard,
  toShareCard,
} from '../mappers/share-card.mapper.js';
import { SiteContextMapper } from '../mappers/site-context.mapper.js';
import { resolveLocale } from '../mappers/site-locale.js';
import {
  SHARE_CACHE_BYTES,
  SHARE_PICTURE_TIMEOUT_MS,
} from '../rendering.constants.js';
import { applyConfig } from '../theme/theme.js';
import type { PortfolioConfig } from '../theme/theme.interface.js';
import { parsePortfolioConfig } from '../theme/theme.validator.js';
import { IMAGE_KEY } from './site-images.service.js';

export interface ShareImageRequest {
  username: string;
  projectSlug: string | null;
  lang: string | null;
}

export interface ShareImage {
  card: ShareCard;
  version: string;
}

async function readAtMost(
  stream: Readable,
  maxBytes: number,
): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stream as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > maxBytes) {
      return null;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

@Injectable()
export class ShareImagesService {
  private readonly cache = new Map<string, Buffer>();
  private readonly generations = new Map<string, Promise<Buffer>>();
  private cachedBytes = 0;

  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly portfolios: PortfoliosService,
    private readonly projects: ProjectsService,
    private readonly templates: TemplateRegistryService,
    private readonly encoder: ShareImageEncoderService,
    @Inject('StorageService') private readonly storage: StorageService,
  ) {}

  async find({
    username,
    projectSlug,
    lang,
  }: ShareImageRequest): Promise<ShareImage> {
    const portfolio = await this.portfolios.getPublished(username);
    const config = parsePortfolioConfig(portfolio.config);
    const card = toShareCard({
      portfolio,
      project:
        projectSlug === null
          ? null
          : await this.findProject(portfolio, config, projectSlug),
      theme: applyConfig(
        this.templates.getTheme(portfolio.template.slug),
        config,
      ),
      locale: resolveLocale(portfolio, lang),
      origins: this.origins,
    });
    return { card, version: shareCardVersion(card) };
  }

  findProduct(lang: string | null): ShareImage {
    const card = toProductShareCard(this.origins, lang === 'en' ? 'en' : 'fr');
    return { card, version: shareCardVersion(card) };
  }

  async get({ card, version }: ShareImage): Promise<Buffer> {
    const cached = this.cache.get(version);
    if (cached) {
      this.cache.delete(version);
      this.cache.set(version, cached);
      return cached;
    }
    let generation = this.generations.get(version);
    if (!generation) {
      generation = this.generate(card, version).finally(() =>
        this.generations.delete(version),
      );
      this.generations.set(version, generation);
    }
    return generation;
  }

  private async findProject(
    portfolio: Portfolio,
    config: PortfolioConfig,
    slug: string,
  ): Promise<Project> {
    const project = SiteContextMapper.isVisible('projects', config)
      ? (await this.projects.findPublished(portfolio.id)).find(
          (published) => published.slug === slug,
        )
      : undefined;
    if (!project) {
      throw new PageNotFoundException();
    }
    return project;
  }

  private async generate(card: ShareCard, version: string): Promise<Buffer> {
    const image = await this.encoder.encode(card, () =>
      this.readPicture(card.picture!.key),
    );
    this.keep(version, image);
    return image;
  }

  private keep(version: string, image: Buffer): void {
    this.cache.set(version, image);
    this.cachedBytes += image.length;
    for (const [oldest, { length }] of this.cache) {
      if (this.cachedBytes <= SHARE_CACHE_BYTES) {
        break;
      }
      this.cache.delete(oldest);
      this.cachedBytes -= length;
    }
  }

  private async readPicture(key: string): Promise<Buffer | null> {
    if (!IMAGE_KEY.test(key)) {
      return null;
    }
    const limit = new AbortController();
    const timer = setTimeout(
      () => limit.abort(new StorageUnavailableException()),
      SHARE_PICTURE_TIMEOUT_MS,
    );
    let stream: Readable | undefined;
    try {
      stream = await withTimeLimit(
        this.storage.openStream(key),
        limit.signal,
        (late) => late.destroy(),
      );
      return await withTimeLimit(
        readAtMost(stream, MAX_IMAGE_BYTES),
        limit.signal,
      );
    } finally {
      clearTimeout(timer);
      stream?.destroy();
    }
  }
}
