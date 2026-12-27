import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository, type SelectQueryBuilder } from 'typeorm';
import { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import { FeedbackMessage } from '../entities/feedback-message.entity.js';
import {
  AuthoredFeedback,
  FeedbackQuery,
  FeedbackRepository,
  NewFeedback,
} from './feedback.repository.js';

type JoinedFeedback = FeedbackMessage & { portfolio?: Portfolio | null };

@Injectable()
export class TypeOrmFeedbackRepository implements FeedbackRepository {
  constructor(
    @InjectRepository(FeedbackMessage)
    private readonly messages: Repository<FeedbackMessage>,
  ) {}

  async record(feedback: NewFeedback): Promise<void> {
    await this.messages.insert(feedback);
  }

  async findPage({
    status,
    page,
    pageSize,
  }: FeedbackQuery): Promise<[AuthoredFeedback[], number]> {
    const query = this.withAuthor()
      .orderBy('feedback.createdAt', 'DESC')
      .addOrderBy('feedback.id', 'DESC')
      .offset((page - 1) * pageSize)
      .limit(pageSize);
    if (status !== undefined) {
      query.where(
        status === 'open'
          ? 'feedback.resolvedAt IS NULL'
          : 'feedback.resolvedAt IS NOT NULL',
      );
    }
    const [items, total] = await query.getManyAndCount();
    return [items.map(toAuthored), total];
  }

  async findById(id: number): Promise<AuthoredFeedback | null> {
    const found = await this.withAuthor()
      .where('feedback.id = :id', { id })
      .getOne();
    return found && toAuthored(found);
  }

  findByUser(userId: number): Promise<FeedbackMessage[]> {
    return this.messages.find({
      where: { userId },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
  }

  async resolveOpen(id: number, resolvedAt: Date): Promise<void> {
    await this.messages.update({ id, resolvedAt: IsNull() }, { resolvedAt });
  }

  private withAuthor(): SelectQueryBuilder<FeedbackMessage> {
    return this.messages
      .createQueryBuilder('feedback')
      .innerJoin('feedback.user', 'user')
      .leftJoinAndMapOne(
        'feedback.portfolio',
        Portfolio,
        'portfolio',
        'portfolio.userId = feedback.userId',
      )
      .select([
        'feedback',
        'user.id',
        'user.email',
        'portfolio.id',
        'portfolio.username',
      ]);
  }
}

function toAuthored({
  id,
  page,
  message,
  createdAt,
  resolvedAt,
  user,
  portfolio,
}: JoinedFeedback): AuthoredFeedback {
  return {
    id,
    page,
    message,
    createdAt,
    resolvedAt,
    author: { username: portfolio?.username ?? null, email: user.email },
  };
}
