import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { DuplicateAccountException } from '../../common/exceptions/users/duplicate-account.exception.js';
import { OauthAccount } from '../entities/oauth-account.entity.js';
import { User } from '../entities/user.entity.js';
import {
  NewOauthAccount,
  OauthSignIn,
  UsersRepository,
} from './users.repository.js';

@Injectable()
export class TypeOrmUsersRepository implements UsersRepository {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(OauthAccount)
    private readonly oauthAccounts: Repository<OauthAccount>,
  ) {}

  findById(id: number): Promise<User | null> {
    return this.users.findOneBy({ id });
  }

  async revokeSessions(id: number, sessionVersion: number): Promise<void> {
    await this.users.increment({ id, sessionVersion }, 'sessionVersion', 1);
  }

  async findByOauthAccount(
    provider: string,
    providerUserId: string,
  ): Promise<OauthSignIn | null> {
    const account = await this.oauthAccounts.findOneBy({
      provider,
      providerUserId,
    });
    const user = account && (await this.findById(account.userId));
    return user ? { user, login: account.login } : null;
  }

  findOauthAccounts(userId: number): Promise<OauthAccount[]> {
    return this.oauthAccounts.find({
      where: { userId },
      order: { provider: 'ASC' },
    });
  }

  emailExists(email: string): Promise<boolean> {
    return this.users.existsBy({ email });
  }

  async createWithOauthAccount({
    email,
    provider,
    providerUserId,
    login,
  }: NewOauthAccount): Promise<User> {
    try {
      return await this.users.manager.transaction(async (manager) => {
        const user = await manager.save(User, { email });
        await manager.insert(OauthAccount, {
          provider,
          providerUserId,
          userId: user.id,
          login,
        });
        return user;
      });
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === 'ER_DUP_ENTRY'
      ) {
        throw new DuplicateAccountException();
      }
      throw error;
    }
  }

  async updateOauthLogin(
    provider: string,
    providerUserId: string,
    login: string,
  ): Promise<void> {
    await this.oauthAccounts.update({ provider, providerUserId }, { login });
  }
}
