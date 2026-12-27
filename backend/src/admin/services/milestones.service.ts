import { Inject, Injectable } from '@nestjs/common';
import type {
  MilestoneRepository,
  MilestoneTotals,
} from '../persistence/milestone.repository.js';

@Injectable()
export class MilestonesService {
  constructor(
    @Inject('MilestonesRepository')
    private readonly milestones: MilestoneRepository,
  ) {}

  getTotals(): Promise<MilestoneTotals> {
    return this.milestones.getTotals();
  }
}
