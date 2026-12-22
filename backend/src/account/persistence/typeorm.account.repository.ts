import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfirmationMismatchException } from '../../common/exceptions/account/confirmation-mismatch.exception.js';
import { InvalidSessionException } from '../../common/exceptions/auth/invalid-session.exception.js';
import { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import { User } from '../../users/entities/user.entity.js';
import { AccountRepository } from './account.repository.js';

@Injectable()
export class TypeOrmAccountRepository implements AccountRepository {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  deleteConfirmed(
    userId: number,
    confirmation: string,
  ): Promise<number | null> {
    return this.users.manager.transaction('READ COMMITTED', async (manager) => {
      const account = await manager.findOne(User, {
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!account) {
        throw new InvalidSessionException();
      }
      const portfolio = await manager.findOneBy(Portfolio, { userId });
      if (confirmation !== (portfolio?.username ?? account.email)) {
        throw new ConfirmationMismatchException();
      }
      await manager.delete(User, userId);
      return portfolio?.id ?? null;
    });
  }
}
