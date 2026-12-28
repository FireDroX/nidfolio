import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailTakenException } from '../../common/exceptions/auth/email-taken.exception.js';
import { EmailUnverifiedException } from '../../common/exceptions/auth/email-unverified.exception.js';
import { RegistrationClosedException } from '../../common/exceptions/auth/registration-closed.exception.js';
import { DuplicateAccountException } from '../../common/exceptions/users/duplicate-account.exception.js';
import { isRegistrationOpen } from '../../config/registration.js';
import type { OauthAccount } from '../entities/oauth-account.entity.js';
import type { User } from '../entities/user.entity.js';
import type { GithubIdentity } from '../interfaces/github-identity.interface.js';
import type { UsersRepository } from '../persistence/users.repository.js';

const GITHUB = 'github';

@Injectable()
export class UsersService {
  constructor(
    @Inject('UsersRepository') private readonly repository: UsersRepository,
    private readonly config: ConfigService,
  ) {}

  findById(id: number): Promise<User | null> {
    return this.repository.findById(id);
  }

  async findBySession(
    id: number,
    sessionVersion: number,
  ): Promise<User | null> {
    const account = await this.findById(id);
    return account?.sessionVersion === sessionVersion ? account : null;
  }

  revokeSessions(id: number, sessionVersion: number): Promise<void> {
    return this.repository.revokeSessions(id, sessionVersion);
  }

  findOauthAccounts(userId: number): Promise<OauthAccount[]> {
    return this.repository.findOauthAccounts(userId);
  }

  async signInWithGithub({
    id,
    login,
    verifiedEmail,
  }: GithubIdentity): Promise<User> {
    const providerUserId = String(id);
    const known = await this.repository.findByOauthAccount(
      GITHUB,
      providerUserId,
    );
    if (known) {
      if (known.login !== login) {
        await this.repository.updateOauthLogin(GITHUB, providerUserId, login);
      }
      return known.user;
    }
    if (!isRegistrationOpen(this.config)) {
      throw new RegistrationClosedException();
    }
    if (verifiedEmail === null) {
      throw new EmailUnverifiedException();
    }
    if (await this.repository.emailExists(verifiedEmail)) {
      return this.createdMeanwhile(providerUserId);
    }
    try {
      return await this.repository.createWithOauthAccount({
        email: verifiedEmail,
        provider: GITHUB,
        providerUserId,
        login,
      });
    } catch (error) {
      if (error instanceof DuplicateAccountException) {
        return this.createdMeanwhile(providerUserId);
      }
      throw error;
    }
  }

  private async createdMeanwhile(providerUserId: string): Promise<User> {
    const created = await this.repository.findByOauthAccount(
      GITHUB,
      providerUserId,
    );
    if (!created) {
      throw new EmailTakenException();
    }
    return created.user;
  }
}
