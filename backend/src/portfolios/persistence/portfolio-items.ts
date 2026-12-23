import {
  EntityManager,
  EntityTarget,
  FindOptionsOrder,
  FindOptionsWhere,
} from 'typeorm';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { InvalidRequestException } from '../../common/exceptions/validation/invalid-request.exception.js';
import { Portfolio } from '../entities/portfolio.entity.js';

interface PortfolioItem {
  id: number;
  portfolioId: number;
  position: number;
}

export const IN_ORDER = { position: 'ASC', id: 'ASC' } as const;

export function withLockedPortfolio<T>(
  manager: EntityManager,
  portfolioId: number,
  work: (manager: EntityManager, portfolio: Portfolio) => Promise<T>,
): Promise<T> {
  return manager.transaction('READ COMMITTED', async (transaction) => {
    const portfolio = await transaction.findOne(Portfolio, {
      where: { id: portfolioId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!portfolio) {
      throw new PortfolioNotFoundException();
    }
    return work(transaction, portfolio);
  });
}

export async function reorderItems<T extends PortfolioItem>(
  manager: EntityManager,
  entity: EntityTarget<T>,
  portfolioId: number,
  ids: number[],
  field: string,
): Promise<T[]> {
  const where = { portfolioId } as FindOptionsWhere<T>;
  const items = await manager.findBy(entity, where);
  if (
    ids.length !== items.length ||
    !items.every(({ id }) => ids.includes(id))
  ) {
    throw new InvalidRequestException('Invalid field', field);
  }
  for (const [position, id] of ids.entries()) {
    await manager.update(entity as EntityTarget<PortfolioItem>, id, {
      position,
    });
  }
  return manager.find(entity, {
    where,
    order: IN_ORDER as FindOptionsOrder<T>,
  });
}
