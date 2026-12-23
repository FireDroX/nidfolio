import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';
import { Portfolio } from '../../../portfolios/entities/portfolio.entity.js';
import { Project } from '../../../projects/entities/project.entity.js';
import { StorageIdentity } from '../entities/storage-identity.entity.js';
import { StorageReferenceRepository } from './storage-reference.repository.js';

const LOCK_NAME = String.raw`CONCAT('storage-cleanup:', DATABASE())`;

@Injectable()
export class TypeOrmStorageReferenceRepository implements StorageReferenceRepository {
  constructor(
    @InjectRepository(Portfolio)
    private readonly portfolios: Repository<Portfolio>,
    @InjectRepository(Project)
    private readonly projects: Repository<Project>,
    @InjectRepository(StorageIdentity)
    private readonly identities: Repository<StorageIdentity>,
  ) {}

  async withLock(operation: () => Promise<void>): Promise<boolean> {
    const runner = this.portfolios.manager.connection.createQueryRunner();
    try {
      const [{ locked }] = (await runner.query(
        `SELECT GET_LOCK(${LOCK_NAME}, 0) AS locked`,
      )) as { locked: number | string | null }[];
      if (Number(locked) !== 1) {
        return false;
      }
      try {
        await operation();
      } finally {
        await runner.query(`SELECT RELEASE_LOCK(${LOCK_NAME})`);
      }
      return true;
    } finally {
      await runner.release();
    }
  }

  async findNextPortfolioId(): Promise<number | null> {
    const [table] = await this.portfolios.query<
      { next: number | string | null }[]
    >(
      String.raw`SELECT AUTO_INCREMENT AS next FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'portfolios'`,
    );
    const next = table?.next ?? null;
    return next === null ? null : Number(next);
  }

  async findReferences(portfolioIds: number[]): Promise<Map<number, string[]>> {
    const portfolios = await this.portfolios.find({
      where: { id: In(portfolioIds) },
      select: { id: true, avatarKey: true },
    });
    const projects = await this.projects.find({
      where: { portfolioId: In(portfolioIds) },
      select: { id: true, portfolioId: true, imageKey: true, bundleKey: true },
    });
    const references = new Map(
      portfolios.map(({ id, avatarKey }) => [
        id,
        avatarKey === null ? [] : [avatarKey],
      ]),
    );
    for (const { portfolioId, imageKey, bundleKey } of projects) {
      references
        .get(portfolioId)
        ?.push(...[imageKey, bundleKey].filter((key) => key !== null));
    }
    return references;
  }

  async findStorageIdentity(): Promise<string | null> {
    const row = await this.identities.findOneBy({ id: 1 });
    return row?.identity ?? null;
  }

  async findBundleKeys(): Promise<string[]> {
    const projects = await this.projects.find({
      where: { bundleKey: Not(IsNull()) },
      select: { id: true, bundleKey: true },
    });
    return projects.flatMap(({ bundleKey }) => bundleKey ?? []);
  }
}
