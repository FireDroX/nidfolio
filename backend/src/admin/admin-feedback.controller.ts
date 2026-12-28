import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { FeedbackNotFoundException } from '../common/exceptions/feedback/feedback-not-found.exception.js';
import { AdminGuard } from '../common/guards/admin.guard.js';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe.js';
import { FeedbackService } from '../feedback/services/feedback.service.js';
import { parseItemId } from '../portfolios/item-id.js';
import {
  FeedbackPageResponseDto,
  FeedbackResponseDto,
} from './dto/feedback-response.dto.js';
import {
  LIST_FEEDBACK_QUERY_SCHEMA,
  ListFeedbackQueryDto,
} from './dto/list-feedback-query.dto.js';
import { toFeedbackResponse } from './mappers/feedback-response.mapper.js';

@Controller('admin/feedback')
@UseGuards(AdminGuard)
export class AdminFeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Get()
  async list(
    @Query(new SchemaValidationPipe(LIST_FEEDBACK_QUERY_SCHEMA))
    { status, page = '1' }: ListFeedbackQueryDto,
  ): Promise<FeedbackPageResponseDto> {
    const { items, ...rest } = await this.feedback.list({
      status,
      page: Number(page),
    });
    return { items: items.map(toFeedbackResponse), ...rest };
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  async resolve(@Param('id') id: string): Promise<FeedbackResponseDto> {
    const feedbackId = parseItemId(id);
    if (feedbackId === null) {
      throw new FeedbackNotFoundException();
    }
    return toFeedbackResponse(await this.feedback.resolve(feedbackId));
  }
}
