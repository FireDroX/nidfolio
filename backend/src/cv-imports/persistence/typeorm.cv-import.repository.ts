import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThanOrEqual, Or, Repository } from 'typeorm';
import { InvalidSessionException } from '../../common/exceptions/auth/invalid-session.exception.js';
import { User } from '../../users/entities/user.entity.js';
import type { CvProposal } from '../cv-proposal.interface.js';
import { CvImportDay } from '../entities/cv-import-day.entity.js';
import { CvImport } from '../entities/cv-import.entity.js';
import {
  CvImportCall,
  CvImportRepository,
  CvImportUsage,
} from './cv-import.repository.js';

const CREATE_DAY = String.raw`INSERT INTO cv_import_days (day) VALUES (?) ON DUPLICATE KEY UPDATE calls = calls`;

const COUNT_CALL = String.raw`UPDATE cv_import_days SET calls = calls + 1 WHERE day = ?`;

const RECORD_CALL = String.raw`INSERT INTO cv_imports (user_id, last_call_at) VALUES (?, ?) ON DUPLICATE KEY UPDATE last_call_at = VALUES(last_call_at)`;

const ADD_NEURONS = String.raw`UPDATE cv_import_days SET neurons = neurons + ? WHERE day = ?`;

@Injectable()
export class TypeOrmCvImportRepository implements CvImportRepository {
  constructor(
    @InjectRepository(CvImport)
    private readonly imports: Repository<CvImport>,
    @InjectRepository(CvImportDay)
    private readonly days: Repository<CvImportDay>,
  ) {}

  find(userId: number): Promise<CvImport | null> {
    return this.imports.findOneBy({ userId });
  }

  async findUsage(userId: number, day: string): Promise<CvImportUsage> {
    const previous = await this.imports.findOneBy({ userId });
    const total = await this.days.findOneBy({ day });
    return {
      lastCallAt: previous?.lastCallAt ?? null,
      callsOfTheDay: total?.calls ?? 0,
    };
  }

  reserve(
    { userId, day, calledAt }: CvImportCall,
    assertAllowed: (usage: CvImportUsage) => void,
  ): Promise<void> {
    return this.imports.manager.transaction(
      'READ COMMITTED',
      async (manager) => {
        const account = await manager.findOne(User, {
          where: { id: userId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!account) {
          throw new InvalidSessionException();
        }
        await manager.query(CREATE_DAY, [day]);
        const total = await manager.findOneOrFail(CvImportDay, {
          where: { day },
          lock: { mode: 'pessimistic_write' },
        });
        const previous = await manager.findOneBy(CvImport, { userId });
        assertAllowed({
          lastCallAt: previous?.lastCallAt ?? null,
          callsOfTheDay: total.calls,
        });
        await manager.query(COUNT_CALL, [day]);
        await manager.query(RECORD_CALL, [userId, calledAt]);
      },
    );
  }

  async addNeurons(day: string, neurons: number): Promise<void> {
    await this.days.query(ADD_NEURONS, [neurons, day]);
  }

  async saveProposal(
    userId: number,
    proposal: CvProposal,
    expiresAt: Date,
  ): Promise<void> {
    const { affected } = await this.imports.update(
      { userId },
      { proposal, expiresAt },
    );
    if (!affected) {
      throw new InvalidSessionException();
    }
  }

  async deleteStale(calledUpTo: Date, now: Date): Promise<number> {
    const { affected } = await this.imports.delete({
      lastCallAt: LessThanOrEqual(calledUpTo),
      expiresAt: Or(IsNull(), LessThanOrEqual(now)),
    });
    return affected ?? 0;
  }
}
