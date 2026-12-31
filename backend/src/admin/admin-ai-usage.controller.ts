import { Controller, Get, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../common/guards/admin.guard.js';
import { AiUsageResponseDto } from './dto/ai-usage-response.dto.js';
import { AiUsageService } from './services/ai-usage.service.js';

@Controller('admin/ai-usage')
@UseGuards(AdminGuard)
export class AdminAiUsageController {
  constructor(private readonly aiUsage: AiUsageService) {}

  @Get()
  find(): Promise<AiUsageResponseDto> {
    return this.aiUsage.getToday();
  }
}
