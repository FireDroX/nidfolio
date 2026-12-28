import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { User } from '../users/entities/user.entity.js';
import { RecentViewsResponseDto } from './dto/recent-views-response.dto.js';
import { ViewsService } from './services/views.service.js';

@Controller('portfolio/views')
@UseGuards(SessionGuard)
export class PortfolioViewsController {
  constructor(private readonly views: ViewsService) {}

  @Get()
  recent(@CurrentAccount() account: User): Promise<RecentViewsResponseDto> {
    return this.views.countRecent(account.id);
  }
}
