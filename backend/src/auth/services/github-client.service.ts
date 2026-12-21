import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { GithubUnavailableException } from '../../common/exceptions/auth/github-unavailable.exception.js';
import { InvalidCodeException } from '../../common/exceptions/auth/invalid-code.exception.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { GithubIdentity } from '../../users/interfaces/github-identity.interface.js';

const AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const TOKEN_URL = 'https://github.com/login/oauth/access_token';
const API_URL = 'https://api.github.com';
const API_VERSION = '2022-11-28';
const TIMEOUT_MS = 10_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isShortText(value: unknown, maxLength: number): value is string {
  return (
    typeof value === 'string' && value.length > 0 && value.length <= maxLength
  );
}

@Injectable()
export class GithubClient {
  private readonly logger = new Logger(GithubClient.name);
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly redirectUri: string;

  constructor(
    config: ConfigService,
    @Inject('Origins') private readonly origins: Origins,
  ) {
    this.clientId = config.getOrThrow<string>('GITHUB_CLIENT_ID');
    this.clientSecret = config.getOrThrow<string>('GITHUB_CLIENT_SECRET');
    this.redirectUri = `${origins.app.origin}/api/auth/github/callback`;
  }

  authorizationUrl(state: string, codeVerifier: string): string {
    const url = new URL(AUTHORIZE_URL);
    url.search = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      scope: 'user:email',
      state,
      code_challenge: createHash('sha256')
        .update(codeVerifier)
        .digest('base64url'),
      code_challenge_method: 'S256',
    }).toString();
    return url.href;
  }

  async authenticate(
    code: string,
    codeVerifier: string,
  ): Promise<GithubIdentity> {
    const token = await this.exchangeCode(code, codeVerifier);
    const user = await this.readApi('/user', token);
    const emails = await this.readApi('/user/emails?per_page=100', token);
    return this.toIdentity(user, emails);
  }

  private async exchangeCode(
    code: string,
    codeVerifier: string,
  ): Promise<string> {
    const answer = await this.requestJson(TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': this.origins.appName,
      },
      body: JSON.stringify({
        client_id: this.clientId,
        client_secret: this.clientSecret,
        code,
        redirect_uri: this.redirectUri,
        code_verifier: codeVerifier,
      }),
    });
    if (!isRecord(answer)) {
      throw this.unavailable('malformed answer');
    }
    const { error, access_token: token } = answer;
    if (error === 'bad_verification_code') {
      this.logger.warn(`invalid_code: ${error}`);
      throw new InvalidCodeException();
    }
    if (error !== undefined) {
      const isErrorName =
        typeof error === 'string' && /^[a-z_]{1,64}$/.test(error);
      throw this.unavailable(isErrorName ? error : 'unknown error');
    }
    if (typeof token !== 'string' || token === '') {
      throw this.unavailable('malformed answer');
    }
    return token;
  }

  private readApi(path: string, token: string): Promise<unknown> {
    return this.requestJson(`${API_URL}${path}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'User-Agent': this.origins.appName,
        'X-GitHub-Api-Version': API_VERSION,
      },
    });
  }

  private async requestJson(url: string, init: RequestInit): Promise<unknown> {
    let response: Response | undefined;
    try {
      response = await fetch(url, {
        ...init,
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) {
        return await response.json();
      }
    } catch {
      throw this.unavailable(
        response ? `status ${response.status}, unreadable answer` : 'no answer',
      );
    }
    throw this.unavailable(`status ${response.status}`);
  }

  private toIdentity(user: unknown, emails: unknown): GithubIdentity {
    if (!isRecord(user) || !Array.isArray(emails)) {
      throw this.unavailable('malformed answer');
    }
    const { id, login } = user;
    const primary = emails.find(
      (entry): entry is Record<string, unknown> =>
        isRecord(entry) && entry.primary === true && entry.verified === true,
    );
    const email = primary ? primary.email : null;
    if (
      typeof id !== 'number' ||
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      !isShortText(login, 64) ||
      !(email === null || isShortText(email, 254))
    ) {
      throw this.unavailable('malformed answer');
    }
    return { id, login, verifiedEmail: email };
  }

  private unavailable(detail: string): GithubUnavailableException {
    this.logger.warn(`github_unavailable: ${detail}`);
    return new GithubUnavailableException();
  }
}
