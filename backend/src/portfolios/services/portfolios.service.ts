import { Inject, Injectable } from '@nestjs/common';
import {
  IncompletePortfolioException,
  type MissingToPublish,
} from '../../common/exceptions/portfolios/incomplete-portfolio.exception.js';
import { InvalidConfigException } from '../../common/exceptions/portfolios/invalid-config.exception.js';
import { InvalidUsernameException } from '../../common/exceptions/portfolios/invalid-username.exception.js';
import { OwnPortfolioSuspensionException } from '../../common/exceptions/portfolios/own-portfolio-suspension.exception.js';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { PortfolioSuspendedException } from '../../common/exceptions/portfolios/portfolio-suspended.exception.js';
import { ReservedUsernameException } from '../../common/exceptions/portfolios/reserved-username.exception.js';
import { InvalidPortfolioConfigException } from '../../common/exceptions/rendering/invalid-portfolio-config.exception.js';
import { parsePortfolioConfig } from '../../rendering/theme/theme.validator.js';
import type { Template } from '../../templates/entities/template.entity.js';
import { TemplatesService } from '../../templates/services/templates.service.js';
import type { User } from '../../users/entities/user.entity.js';
import { CONFIG_MAX_LENGTH } from '../appearance.constants.js';
import type { UsernameStatus } from '../dto/username-availability-response.dto.js';
import type { Portfolio } from '../entities/portfolio.entity.js';
import type {
  ListedPortfolio,
  PortfolioChanges,
  PortfolioContent,
  PortfolioRepository,
} from '../persistence/portfolio.repository.js';
import { findUsernameProblem } from '../username-rules.js';

const NEW_PORTFOLIO = {
  status: 'draft',
  defaultLocale: 'fr',
  headline: { fr: 'Bienvenue sur mon portfolio' },
  config: { version: 1 },
} as const;

export interface AppearanceRequest {
  template?: string;
  config?: Record<string, unknown>;
}

export interface Appearance {
  template: Template | null;
  config: Record<string, unknown> | null;
}

export interface Moderation {
  portfolio: Portfolio;
  changed: boolean;
  previousReason: string | null;
}

function isTooLong(config: Record<string, unknown>): boolean {
  try {
    return JSON.stringify(config).length > CONFIG_MAX_LENGTH;
  } catch (error) {
    if (error instanceof RangeError) {
      return true;
    }
    throw error;
  }
}

function assertValidConfig(config: Record<string, unknown>): void {
  if (isTooLong(config)) {
    throw new InvalidConfigException();
  }
  try {
    parsePortfolioConfig(config);
  } catch (error) {
    if (error instanceof InvalidPortfolioConfigException) {
      throw new InvalidConfigException();
    }
    throw error;
  }
}

function findMissing({
  displayName,
  headline,
  defaultLocale,
}: Portfolio): MissingToPublish[] {
  const missing: MissingToPublish[] = [];
  if (!displayName.trim()) {
    missing.push('displayName');
  }
  if (!headline[defaultLocale]?.trim()) {
    missing.push('headline');
  }
  return missing;
}

@Injectable()
export class PortfoliosService {
  constructor(
    @Inject('PortfoliosRepository')
    private readonly portfolios: PortfolioRepository,
    private readonly templates: TemplatesService,
  ) {}

  async getPublished(username: string): Promise<Portfolio> {
    const portfolio =
      findUsernameProblem(username) === null
        ? await this.portfolios.findPublishedByUsername(username)
        : null;
    if (portfolio === null) {
      throw new PortfolioNotFoundException();
    }
    return portfolio;
  }

  findPublishedAfter(
    afterId: number,
    limit: number,
  ): Promise<ListedPortfolio[]> {
    return this.portfolios.findPublishedAfter(afterId, limit);
  }

  async getUsernameStatus(username: string): Promise<UsernameStatus> {
    const problem = findUsernameProblem(username);
    if (problem !== null) {
      return problem;
    }
    return (await this.portfolios.usernameExists(username))
      ? 'taken'
      : 'available';
  }

  findOwn(userId: number): Promise<Portfolio | null> {
    return this.portfolios.findByUserId(userId);
  }

  async getOwn(userId: number): Promise<Portfolio> {
    const portfolio = await this.portfolios.findByUserId(userId);
    if (portfolio === null) {
      throw new PortfolioNotFoundException();
    }
    return portfolio;
  }

  async create(
    { id, plan }: User,
    username: string,
    templateSlug: string,
  ): Promise<Portfolio> {
    const problem = findUsernameProblem(username);
    if (problem === 'invalid') {
      throw new InvalidUsernameException();
    }
    if (problem === 'reserved') {
      throw new ReservedUsernameException();
    }
    const template = await this.templates.getUsable(templateSlug, plan);
    await this.portfolios.create(
      {
        ...NEW_PORTFOLIO,
        userId: id,
        username,
        displayName: username,
        templateId: template.id,
      },
      new Date(),
    );
    return this.getOwn(id);
  }

  async checkAppearance(
    plan: string,
    { template, config }: AppearanceRequest,
    current: Template,
  ): Promise<Appearance> {
    if (config !== undefined) {
      assertValidConfig(config);
    }
    return {
      template:
        template === undefined
          ? null
          : template === current.slug
            ? current
            : await this.templates.getUsable(template, plan),
      config: config ?? null,
    };
  }

  async updateAppearance(
    { id, plan }: User,
    request: AppearanceRequest,
  ): Promise<Portfolio> {
    const portfolio = await this.getOwn(id);
    const { template, config } = await this.checkAppearance(
      plan,
      request,
      portfolio.template,
    );
    await this.portfolios.updateByUserId(id, (current) => ({
      ...(config !== null && { config }),
      ...(template !== null &&
        template.id !== current.templateId && { templateId: template.id }),
    }));
    return this.getOwn(id);
  }

  publish(userId: number): Promise<Portfolio> {
    return this.changeStatus(userId, (current) => {
      if (current.status === 'published') {
        return {};
      }
      const missing = findMissing(current);
      if (missing.length > 0) {
        throw new IncompletePortfolioException(missing);
      }
      return {
        status: 'published',
        ...(!current.firstPublicationUndated && {
          firstPublishedAt: current.firstPublishedAt ?? new Date(),
        }),
      };
    });
  }

  unpublish(userId: number): Promise<Portfolio> {
    return this.changeStatus(userId, ({ status, firstPublishedAt }) =>
      status === 'draft'
        ? {}
        : {
            status: 'draft',
            ...(firstPublishedAt === null && { firstPublicationUndated: true }),
          },
    );
  }

  async recordLinkCopy(userId: number): Promise<void> {
    const portfolio = await this.portfolios.updateByUserId(
      userId,
      ({ status, linkCopiedAt }) =>
        status === 'published' && linkCopiedAt === null
          ? { linkCopiedAt: new Date() }
          : {},
    );
    if (portfolio === null) {
      throw new PortfolioNotFoundException();
    }
  }

  suspend(
    portfolioId: number,
    adminId: number,
    reason: string,
  ): Promise<Moderation> {
    return this.moderate(portfolioId, (current) => {
      if (current.userId === adminId) {
        throw new OwnPortfolioSuspensionException();
      }
      if (
        current.status === 'suspended' &&
        current.suspensionReason === reason
      ) {
        return {};
      }
      return {
        status: 'suspended',
        suspensionReason: reason,
        ...(current.status === 'published' &&
          current.firstPublishedAt === null && {
            firstPublicationUndated: true,
          }),
      };
    });
  }

  liftSuspension(portfolioId: number): Promise<Moderation> {
    return this.moderate(portfolioId, ({ status }) =>
      status === 'suspended' ? { status: 'draft', suspensionReason: null } : {},
    );
  }

  getContent(portfolioId: number): Promise<PortfolioContent> {
    return this.portfolios.findContent(portfolioId);
  }

  private async moderate(
    portfolioId: number,
    decide: (current: Portfolio) => PortfolioChanges,
  ): Promise<Moderation> {
    let changed = false;
    let previousReason: string | null = null;
    const portfolio = await this.portfolios.updateById(
      portfolioId,
      (current) => {
        previousReason = current.suspensionReason;
        const changes = decide(current);
        changed = Object.keys(changes).length > 0;
        return changes;
      },
    );
    if (portfolio === null) {
      throw new PortfolioNotFoundException();
    }
    return { portfolio, changed, previousReason };
  }

  private async changeStatus(
    userId: number,
    decide: (current: Portfolio) => PortfolioChanges,
  ): Promise<Portfolio> {
    const portfolio = await this.portfolios.updateByUserId(
      userId,
      (current) => {
        if (current.status === 'suspended') {
          throw new PortfolioSuspendedException();
        }
        return decide(current);
      },
    );
    if (portfolio === null) {
      throw new PortfolioNotFoundException();
    }
    return this.getOwn(userId);
  }
}
