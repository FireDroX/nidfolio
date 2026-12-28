import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  EntityManager,
  FindOptionsWhere,
  MoreThan,
  QueryDeepPartialEntity,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { InvalidSessionException } from '../../common/exceptions/auth/invalid-session.exception.js';
import { PortfolioAlreadyExistsException } from '../../common/exceptions/portfolios/portfolio-already-exists.exception.js';
import { UsernameTakenException } from '../../common/exceptions/portfolios/username-taken.exception.js';
import { User } from '../../users/entities/user.entity.js';
import { Link } from '../entities/link.entity.js';
import { PathStep } from '../entities/path-step.entity.js';
import { Portfolio } from '../entities/portfolio.entity.js';
import { Skill } from '../entities/skill.entity.js';
import {
  ListedPortfolio,
  NewLink,
  NewPortfolio,
  PortfolioChanges,
  PortfolioContent,
  PortfolioRepository,
} from './portfolio.repository.js';

@Injectable()
export class TypeOrmPortfolioRepository implements PortfolioRepository {
  constructor(
    @InjectRepository(Portfolio)
    private readonly portfolios: Repository<Portfolio>,
    @InjectRepository(Link) private readonly links: Repository<Link>,
    @InjectRepository(PathStep)
    private readonly pathSteps: Repository<PathStep>,
    @InjectRepository(Skill) private readonly skills: Repository<Skill>,
  ) {}

  findPublishedByUsername(username: string): Promise<Portfolio | null> {
    return this.portfolios.findOne({
      where: { username, status: 'published' },
      relations: { template: true },
    });
  }

  findPublishedAfter(
    afterId: number,
    limit: number,
  ): Promise<ListedPortfolio[]> {
    return this.portfolios.find({
      select: {
        id: true,
        username: true,
        headline: true,
        defaultLocale: true,
        config: true,
      },
      where: { id: MoreThan(afterId), status: 'published' },
      order: { id: 'ASC' },
      take: limit,
    });
  }

  findByUserId(userId: number): Promise<Portfolio | null> {
    return this.portfolios.findOne({
      where: { userId },
      relations: { template: true },
    });
  }

  usernameExists(username: string): Promise<boolean> {
    return this.portfolios.existsBy({ username });
  }

  async create(portfolio: NewPortfolio, termsAcceptedAt: Date): Promise<void> {
    const { userId } = portfolio;
    try {
      await this.portfolios.manager.transaction(
        'READ COMMITTED',
        async (manager) => {
          const account = await manager.findOne(User, {
            where: { id: userId },
            lock: { mode: 'pessimistic_write' },
          });
          if (!account) {
            throw new InvalidSessionException();
          }
          if (await manager.existsBy(Portfolio, { userId })) {
            throw new PortfolioAlreadyExistsException();
          }
          await manager.insert(
            Portfolio,
            portfolio as QueryDeepPartialEntity<Portfolio>,
          );
          await manager.update(User, userId, { termsAcceptedAt });
        },
      );
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === 'ER_DUP_ENTRY'
      ) {
        throw new UsernameTakenException();
      }
      throw error;
    }
  }

  updateByUserId(
    userId: number,
    change: (portfolio: Portfolio) => PortfolioChanges,
  ): Promise<Portfolio | null> {
    return this.updateLocked({ userId }, change);
  }

  updateById(
    id: number,
    change: (portfolio: Portfolio) => PortfolioChanges,
  ): Promise<Portfolio | null> {
    return this.updateLocked({ id }, change);
  }

  private updateLocked(
    where: FindOptionsWhere<Portfolio>,
    change: (portfolio: Portfolio) => PortfolioChanges,
  ): Promise<Portfolio | null> {
    return this.withLockedPortfolio(where, async (manager, portfolio) => {
      const changes = change(portfolio);
      if (Object.keys(changes).length > 0) {
        await manager.update(
          Portfolio,
          portfolio.id,
          changes as QueryDeepPartialEntity<Portfolio>,
        );
      }
      return Object.assign(portfolio, changes);
    });
  }

  replaceLinks(userId: number, links: NewLink[]): Promise<Portfolio | null> {
    return this.withLockedPortfolio({ userId }, async (manager, portfolio) => {
      const portfolioId = portfolio.id;
      await manager.delete(Link, { portfolioId });
      if (links.length > 0) {
        await manager.insert(
          Link,
          links.map((link, position) => ({ ...link, portfolioId, position })),
        );
      }
      return portfolio;
    });
  }

  async findContent(portfolioId: number): Promise<PortfolioContent> {
    const inOrder = {
      where: { portfolioId },
      order: { position: 'ASC', id: 'ASC' },
    } as const;
    const [links, pathSteps, skills] = await Promise.all([
      this.links.find(inOrder),
      this.pathSteps.find(inOrder),
      this.skills.find(inOrder),
    ]);
    return { links, pathSteps, skills };
  }

  private withLockedPortfolio(
    where: FindOptionsWhere<Portfolio>,
    work: (manager: EntityManager, portfolio: Portfolio) => Promise<Portfolio>,
  ): Promise<Portfolio | null> {
    return this.portfolios.manager.transaction(
      'READ COMMITTED',
      async (manager) => {
        const portfolio = await manager.findOne(Portfolio, {
          where,
          lock: { mode: 'pessimistic_write' },
        });
        return portfolio && work(manager, portfolio);
      },
    );
  }
}
