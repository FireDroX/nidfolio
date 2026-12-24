import { Injectable } from '@nestjs/common';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { PREVIEW_TOKEN_PATTERN } from '../../common/variables.global.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import type { User } from '../../users/entities/user.entity.js';
import type { CreatePreviewDto } from '../dto/create-preview.dto.js';
import { type Preview, PreviewStore } from './preview-store.service.js';

export interface PreviewedPortfolio {
  token: string;
  portfolio: Portfolio;
}

export interface PreviewedProject {
  portfolioId: number;
  publicId: string;
}

function withAppearance(
  portfolio: Portfolio,
  { templateSlug, config }: Preview,
): Portfolio {
  return {
    ...portfolio,
    config: config ?? portfolio.config,
    template:
      templateSlug === null
        ? portfolio.template
        : { ...portfolio.template, slug: templateSlug },
  };
}

@Injectable()
export class PreviewsService {
  constructor(
    private readonly store: PreviewStore,
    private readonly portfolios: PortfoliosService,
  ) {}

  async create(
    { id, plan }: User,
    appearance: CreatePreviewDto,
  ): Promise<Preview> {
    const { status, template: current } = await this.portfolios.getOwn(id);
    if (status === 'suspended') {
      throw new PortfolioNotFoundException();
    }
    const { template, config } = await this.portfolios.checkAppearance(
      plan,
      appearance,
      current,
    );
    const preview = this.store.create({
      userId: id,
      templateSlug: template?.slug ?? null,
      config,
    });
    if ((await this.portfolios.getOwn(id)).status === 'suspended') {
      this.store.delete(preview.token);
      throw new PortfolioNotFoundException();
    }
    return preview;
  }

  revoke(userId: number): void {
    this.store.deleteByUser(userId);
  }

  async find(token: string): Promise<PreviewedPortfolio | null> {
    const preview = PREVIEW_TOKEN_PATTERN.test(token)
      ? this.store.get(token)
      : undefined;
    if (!preview) {
      return null;
    }
    const portfolio = await this.portfolios.findOwn(preview.userId);
    if (portfolio === null || portfolio.status === 'suspended') {
      this.store.delete(token);
      return null;
    }
    return { token, portfolio: withAppearance(portfolio, preview) };
  }

  async findProject(temporaryId: string): Promise<PreviewedProject | null> {
    const project = this.store.getProject(temporaryId);
    if (!project) {
      return null;
    }
    const preview = await this.find(project.token);
    return (
      preview && {
        portfolioId: preview.portfolio.id,
        publicId: project.publicId,
      }
    );
  }
}
