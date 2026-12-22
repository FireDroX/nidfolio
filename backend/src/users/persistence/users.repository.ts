import type { OauthAccount } from '../entities/oauth-account.entity.js';
import type { User } from '../entities/user.entity.js';

export interface OauthSignIn {
  user: User;
  login: string;
}

export interface NewOauthAccount {
  email: string;
  provider: string;
  providerUserId: string;
  login: string;
}

export interface UsersRepository {
  findById(id: number): Promise<User | null>;
  revokeSessions(id: number, sessionVersion: number): Promise<void>;
  findByOauthAccount(
    provider: string,
    providerUserId: string,
  ): Promise<OauthSignIn | null>;
  findOauthAccounts(userId: number): Promise<OauthAccount[]>;
  emailExists(email: string): Promise<boolean>;
  createWithOauthAccount(account: NewOauthAccount): Promise<User>;
  updateOauthLogin(
    provider: string,
    providerUserId: string,
    login: string,
  ): Promise<void>;
}
