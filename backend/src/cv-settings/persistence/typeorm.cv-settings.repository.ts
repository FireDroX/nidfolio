import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { CvSettings } from '../../portfolios/entities/cv-settings.js';
import { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { CvSettingsRepository } from './cv-settings.repository.js';

@Injectable()
export class TypeOrmCvSettingsRepository implements CvSettingsRepository {
  constructor(
    @InjectRepository(Portfolio)
    private readonly portfolios: Repository<Portfolio>,
  ) {}

  async find(portfolioId: number): Promise<CvSettings | null> {
    const portfolio = await this.portfolios.findOne({
      select: { id: true, cvSettings: true },
      where: { id: portfolioId },
    });
    return portfolio?.cvSettings ?? null;
  }

  async save(portfolioId: number, settings: CvSettings): Promise<void> {
    await this.portfolios.update(portfolioId, { cvSettings: settings });
  }
}
