import { Inject, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { AccessDeniedException } from '../../common/exceptions/auth/access-denied.exception.js';
import { InvalidCodeException } from '../../common/exceptions/auth/invalid-code.exception.js';
import { InvalidStateException } from '../../common/exceptions/auth/invalid-state.exception.js';
import type { Origins } from '../../origins/origins.interface.js';
import { UsersService } from '../../users/services/users.service.js';
import { safeRedirect } from '../safe-redirect.js';
import { ConsumedStatesService } from './consumed-states.service.js';
import { GithubClient } from './github-client.service.js';
import {
  type Session,
  SessionTokensService,
} from './session-tokens.service.js';

const MAX_CODE_LENGTH = 256;

function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

@Injectable()
export class SignInService {
  constructor(
    private readonly github: GithubClient,
    private readonly sessionTokens: SessionTokensService,
    private readonly consumedStates: ConsumedStatesService,
    private readonly usersService: UsersService,
    @Inject('Origins') private readonly origins: Origins,
  ) {}

  async start(
    redirect: unknown,
  ): Promise<{ authorizationUrl: string; stateToken: string }> {
    const state = randomToken();
    const codeVerifier = randomToken();
    const stateToken = await this.sessionTokens.signPendingSignIn({
      state,
      codeVerifier,
      redirectUrl: safeRedirect(redirect, this.origins.app.origin),
    });
    return {
      authorizationUrl: this.github.authorizationUrl(state, codeVerifier),
      stateToken,
    };
  }

  async complete(
    query: Record<string, unknown>,
    stateToken: string | undefined,
  ): Promise<{ session: Session; redirectUrl: string }> {
    const pending = await this.sessionTokens.readPendingSignIn(stateToken);
    if (
      !pending ||
      query.state !== pending.state ||
      !this.consumedStates.consume(pending.state, pending.expiresAt)
    ) {
      throw new InvalidStateException();
    }
    if (query.error !== undefined) {
      throw new AccessDeniedException();
    }
    const { code } = query;
    if (
      typeof code !== 'string' ||
      code === '' ||
      code.length > MAX_CODE_LENGTH
    ) {
      throw new InvalidCodeException();
    }
    const identity = await this.github.authenticate(code, pending.codeVerifier);
    const account = await this.usersService.signInWithGithub(identity);
    return {
      session: { accountId: account.id, version: account.sessionVersion },
      redirectUrl: pending.redirectUrl,
    };
  }
}
