import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { RateLimit } from '../common/decorators/rate-limit.decorator.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe.js';
import { User } from '../users/entities/user.entity.js';
import {
  CREATE_FEEDBACK_SCHEMA,
  CreateFeedbackDto,
} from './dto/create-feedback.dto.js';
import { FeedbackService } from './services/feedback.service.js';

@Controller('feedback')
@UseGuards(SessionGuard)
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit('feedback')
  submit(
    @CurrentAccount() account: User,
    @Body(new SchemaValidationPipe(CREATE_FEEDBACK_SCHEMA))
    feedback: CreateFeedbackDto,
  ): Promise<void> {
    return this.feedback.submit(account.id, feedback);
  }
}
