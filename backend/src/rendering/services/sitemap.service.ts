import { Inject, Injectable, Logger } from '@nestjs/common';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { errorReason } from '../../common/error-reason.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { ListedPortfolio } from '../../portfolios/persistence/portfolio.repository.js';
import { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import { findUsernameProblem } from '../../portfolios/username-rules.js';
import { ProjectsService } from '../../projects/services/projects.service.js';
import { toSitemapEntries, toUrlset } from '../mappers/sitemap.mapper.js';
import {
  SITEMAP_BATCH,
  SITEMAP_FILE_ADDRESSES,
  SITEMAP_LIFETIME_MS,
} from '../rendering.constants.js';
import type { PortfolioConfig } from '../theme/theme.interface.js';
import { parsePortfolioConfig } from '../theme/theme.validator.js';

const compress = promisify(gzip);

interface Generation {
  startedAt: number;
  files: Promise<Buffer[]>;
}

@Injectable()
export class SitemapService {
  private readonly logger = new Logger(SitemapService.name);
  private generation: Generation | null = null;

  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly portfolios: PortfoliosService,
    private readonly projects: ProjectsService,
  ) {}

  getFiles(): Promise<Buffer[]> {
    const now = Date.now();
    if (
      this.generation !== null &&
      now - this.generation.startedAt < SITEMAP_LIFETIME_MS
    ) {
      return this.generation.files;
    }
    const generation = { startedAt: now, files: this.generate() };
    this.generation = generation;
    generation.files.catch(() => {
      if (this.generation === generation) {
        this.generation = null;
      }
    });
    return generation.files;
  }

  private async generate(): Promise<Buffer[]> {
    const files: Buffer[] = [];
    let entries: string[] = [];
    const closeFile = async () => {
      files.push(await compress(toUrlset(entries)));
      entries = [];
    };
    let lastId = 0;
    let batch: ListedPortfolio[];
    do {
      batch = await this.portfolios.findPublishedAfter(lastId, SITEMAP_BATCH);
      const slugs = Map.groupBy(
        await this.projects.findPublishedSlugs(batch.map(({ id }) => id)),
        ({ portfolioId }) => portfolioId,
      );
      for (const portfolio of batch) {
        const projects = slugs.get(portfolio.id) ?? [];
        for (const entry of this.toEntries(
          portfolio,
          projects.map(({ slug }) => slug),
        )) {
          entries.push(entry);
          if (entries.length === SITEMAP_FILE_ADDRESSES) {
            await closeFile();
          }
        }
        lastId = portfolio.id;
      }
    } while (batch.length === SITEMAP_BATCH);
    if (entries.length > 0 || files.length === 0) {
      await closeFile();
    }
    return files;
  }

  private toEntries(
    portfolio: ListedPortfolio,
    projectSlugs: string[],
  ): string[] {
    if (findUsernameProblem(portfolio.username) !== null) {
      return [];
    }
    const config = this.readConfig(portfolio);
    return config === null
      ? []
      : toSitemapEntries({
          site: this.origins.site,
          portfolio,
          config,
          projectSlugs,
        });
  }

  private readConfig({ id, config }: ListedPortfolio): PortfolioConfig | null {
    try {
      return parsePortfolioConfig(config);
    } catch (error) {
      this.logger.warn(
        `Portfolio ${id} is left out of the sitemap: ${errorReason(error)}`,
      );
      return null;
    }
  }
}
