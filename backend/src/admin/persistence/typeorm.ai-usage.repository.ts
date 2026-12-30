import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CvImportDay } from '../../cv-imports/entities/cv-import-day.entity.js';
import type { AiUsageDay, AiUsageRepository } from './ai-usage.repository.js';

@Injectable()
export class TypeOrmAiUsageRepository implements AiUsageRepository {
  constructor(
    @InjectRepository(CvImportDay)
    private readonly days: Repository<CvImportDay>,
  ) {}

  async findDay(day: string): Promise<AiUsageDay> {
    const total = await this.days.findOneBy({ day });
    return { imports: total?.calls ?? 0, neurons: total?.neurons ?? 0 };
  }
}
