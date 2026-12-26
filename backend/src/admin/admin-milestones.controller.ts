import { Controller, Get, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../common/guards/admin.guard.js';
import { MilestonesResponseDto } from './dto/milestones-response.dto.js';
import { MilestonesService } from './services/milestones.service.js';

@Controller('admin/milestones')
@UseGuards(AdminGuard)
export class AdminMilestonesController {
  constructor(private readonly milestones: MilestonesService) {}

  @Get()
  find(): Promise<MilestonesResponseDto> {
    return this.milestones.getTotals();
  }
}
