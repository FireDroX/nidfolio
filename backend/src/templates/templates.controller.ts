import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { User } from '../users/entities/user.entity.js';
import { TemplateResponseDto } from './dto/template-response.dto.js';
import { TemplatesService } from './services/templates.service.js';

@Controller('templates')
@UseGuards(SessionGuard)
export class TemplatesController {
  constructor(private readonly templates: TemplatesService) {}

  @Get()
  async list(@CurrentAccount() account: User): Promise<TemplateResponseDto[]> {
    const templates = await this.templates.findUsable(account.plan);
    return templates.map((template) => this.templates.describe(template));
  }
}
