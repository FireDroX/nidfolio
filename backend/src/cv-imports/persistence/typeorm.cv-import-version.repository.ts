import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  EntityManager,
  EntityTarget,
  LessThanOrEqual,
  QueryDeepPartialEntity,
  Repository,
} from 'typeorm';
import { InvalidSessionException } from '../../common/exceptions/auth/invalid-session.exception.js';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import { Plan } from '../../plans/entities/plan.entity.js';
import { Link } from '../../portfolios/entities/link.entity.js';
import { PathStep } from '../../portfolios/entities/path-step.entity.js';
import { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import { Skill } from '../../portfolios/entities/skill.entity.js';
import { IN_ORDER } from '../../portfolios/persistence/portfolio-items.js';
import { Project } from '../../projects/entities/project.entity.js';
import { User } from '../../users/entities/user.entity.js';
import type {
  CvImportChanges,
  CvPortfolioState,
} from '../cv-import-version.interface.js';
import { CvImportVersion } from '../entities/cv-import-version.entity.js';
import { CvImport } from '../entities/cv-import.entity.js';
import type {
  CvImportTarget,
  CvImportVersionRepository,
  CvVersionTarget,
  NewCvImportVersion,
  PreparedImport,
  PreparedRestore,
} from './cv-import-version.repository.js';

const LOCKED = { mode: 'pessimistic_write' } as const;

interface PortfolioItem {
  portfolioId: number;
  position: number;
}

async function readState(
  manager: EntityManager,
  portfolio: Portfolio,
): Promise<CvPortfolioState> {
  const inOrder = { where: { portfolioId: portfolio.id }, order: IN_ORDER };
  return {
    portfolio,
    links: await manager.find(Link, inOrder),
    pathSteps: await manager.find(PathStep, inOrder),
    skills: await manager.find(Skill, inOrder),
    projects: await manager.find(Project, inOrder),
  };
}

async function append<T extends PortfolioItem>(
  manager: EntityManager,
  entity: EntityTarget<T>,
  portfolioId: number,
  items: object[],
): Promise<void> {
  if (items.length === 0) {
    return;
  }
  const last = await manager.maximum<PortfolioItem>(entity, 'position', {
    portfolioId,
  });
  const first = last === null ? 0 : last + 1;
  await manager.insert(
    entity,
    items.map((item, index) => ({
      ...item,
      portfolioId,
      position: first + index,
    })) as unknown as QueryDeepPartialEntity<T>[],
  );
}

async function replace<T extends PortfolioItem>(
  manager: EntityManager,
  entity: EntityTarget<T>,
  portfolioId: number,
  items: object[],
): Promise<void> {
  await manager.delete(entity, { portfolioId });
  await append(manager, entity, portfolioId, items);
}

async function replaceSkills(
  manager: EntityManager,
  portfolioId: number,
  skills: NonNullable<CvImportChanges['skills']>,
): Promise<void> {
  await manager.delete(Skill, { portfolioId });
  if (skills.length === 0) {
    return;
  }
  await manager
    .createQueryBuilder()
    .insert()
    .into(Skill)
    .values(
      skills.map((skill, position) => ({ ...skill, portfolioId, position })),
    )
    .orIgnore()
    .updateEntity(false)
    .execute();
}

async function writeSections(
  manager: EntityManager,
  portfolioId: number,
  {
    profile,
    pathSteps,
    skills,
  }: Pick<CvImportChanges, 'profile' | 'pathSteps' | 'skills'>,
): Promise<void> {
  if (profile) {
    await manager.update(
      Portfolio,
      portfolioId,
      profile as QueryDeepPartialEntity<Portfolio>,
    );
  }
  if (pathSteps) {
    await replace(manager, PathStep, portfolioId, pathSteps);
  }
  if (skills) {
    await replaceSkills(manager, portfolioId, skills);
  }
}

@Injectable()
export class TypeOrmCvImportVersionRepository implements CvImportVersionRepository {
  constructor(
    @InjectRepository(CvImportVersion)
    private readonly versions: Repository<CvImportVersion>,
  ) {}

  apply(
    userId: number,
    prepare: (target: CvImportTarget) => PreparedImport,
  ): Promise<NewCvImportVersion> {
    return this.locked(userId, async (manager, account, portfolio) => {
      const stored = await manager.findOne(CvImport, {
        where: { userId },
        lock: LOCKED,
      });
      const state = await readState(manager, portfolio);
      const plan = await manager.findOneByOrFail(Plan, { code: account.plan });
      const { changes, describe } = prepare({ stored, state, plan });
      await writeSections(manager, portfolio.id, changes);
      await append(manager, Link, portfolio.id, changes.links ?? []);
      await append(manager, Project, portfolio.id, changes.projects);
      const written = await manager.findOneByOrFail(Portfolio, {
        id: portfolio.id,
      });
      const version = describe(await readState(manager, written));
      await manager.delete(CvImportVersion, { userId });
      await manager.insert(CvImportVersion, { userId, ...version });
      await manager.update(
        CvImport,
        { userId },
        { proposal: null, expiresAt: null },
      );
      return version;
    });
  }

  find(userId: number): Promise<CvVersionTarget> {
    return this.versions.manager.transaction(
      'REPEATABLE READ',
      async (manager) => {
        const portfolio = await manager.findOneBy(Portfolio, { userId });
        if (!portfolio) {
          throw new PortfolioNotFoundException();
        }
        return {
          version: await manager.findOneBy(CvImportVersion, { userId }),
          state: await readState(manager, portfolio),
        };
      },
    );
  }

  findVersion(userId: number): Promise<CvImportVersion | null> {
    return this.versions.findOneBy({ userId });
  }

  restore(
    userId: number,
    prepare: (target: CvVersionTarget) => PreparedRestore,
  ): Promise<void> {
    return this.locked(userId, async (manager, _account, portfolio) => {
      const version = await manager.findOne(CvImportVersion, {
        where: { userId },
        lock: LOCKED,
      });
      const { content, removedProjectIds } = prepare({
        version,
        state: await readState(manager, portfolio),
      });
      await writeSections(manager, portfolio.id, content);
      if (content.links) {
        await replace(manager, Link, portfolio.id, content.links);
      }
      if (removedProjectIds.length > 0) {
        await manager.delete(Project, removedProjectIds);
      }
      await manager.delete(CvImportVersion, { userId });
    });
  }

  async deleteExpired(now: Date): Promise<number> {
    const { affected } = await this.versions.delete({
      expiresAt: LessThanOrEqual(now),
    });
    return affected ?? 0;
  }

  private locked<T>(
    userId: number,
    work: (
      manager: EntityManager,
      account: User,
      portfolio: Portfolio,
    ) => Promise<T>,
  ): Promise<T> {
    return this.versions.manager.transaction(
      'READ COMMITTED',
      async (manager) => {
        const account = await manager.findOne(User, {
          where: { id: userId },
          lock: LOCKED,
        });
        if (!account) {
          throw new InvalidSessionException();
        }
        const portfolio = await manager.findOne(Portfolio, {
          where: { userId },
          lock: LOCKED,
        });
        if (!portfolio) {
          throw new PortfolioNotFoundException();
        }
        return work(manager, account, portfolio);
      },
    );
  }
}
