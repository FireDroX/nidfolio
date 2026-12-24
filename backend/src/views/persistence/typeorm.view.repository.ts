import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { DailyView } from '../../portfolios/entities/daily-view.entity.js';
import type { ViewRepository } from './view.repository.js';

const RECORD_VIEW = String.raw`INSERT INTO daily_views (portfolio_id, day, views)
SELECT id, ?, 1 FROM portfolios WHERE username = ? AND status = 'published'
ON DUPLICATE KEY UPDATE views = views + 1`;

@Injectable()
export class TypeOrmViewRepository implements ViewRepository {
  constructor(
    @InjectRepository(DailyView)
    private readonly views: Repository<DailyView>,
  ) {}

  async record(username: string, day: string): Promise<void> {
    await this.views.query(RECORD_VIEW, [day, username]);
  }

  async sumSince(portfolioId: number, firstDay: string): Promise<number> {
    const total = await this.views.sum('views', {
      portfolioId,
      day: MoreThanOrEqual(firstDay),
    });
    return Number(total ?? 0);
  }
}
