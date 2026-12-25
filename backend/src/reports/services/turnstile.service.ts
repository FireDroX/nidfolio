import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChallengeFailedException } from '../../common/exceptions/reports/challenge-failed.exception.js';
import { ChallengeUnavailableException } from '../../common/exceptions/reports/challenge-unavailable.exception.js';

export const TURNSTILE_VERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const TURNSTILE_TEST_SITE_KEY = '1x00000000000000000000AA';
export const TURNSTILE_TEST_SECRET_KEY = '1x0000000000000000000000000000000AA';
export const TURNSTILE_TIMEOUT_MS = 10_000;

const REFUSED_TOKEN_CODES: ReadonlySet<unknown> = new Set([
  'missing-input-response',
  'invalid-input-response',
  'timeout-or-duplicate',
]);
const ERROR_CODE_PATTERN = /^[a-z-]{1,64}$/;

interface Verdict {
  success?: unknown;
  'error-codes'?: unknown;
}

@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name);

  constructor(private readonly config: ConfigService) {}

  get siteKey(): string {
    return this.read('TURNSTILE_SITE_KEY') || TURNSTILE_TEST_SITE_KEY;
  }

  async verify(token: string | undefined): Promise<void> {
    if (!token) {
      throw new ChallengeFailedException();
    }
    const verdict = await this.ask(token);
    if (verdict?.success === true) {
      return;
    }
    const codes: unknown = verdict?.['error-codes'];
    if (
      Array.isArray(codes) &&
      codes.length > 0 &&
      codes.every((code) => REFUSED_TOKEN_CODES.has(code))
    ) {
      throw new ChallengeFailedException();
    }
    throw this.unavailable(Array.isArray(codes) ? codes : []);
  }

  private async ask(token: string): Promise<Verdict | null> {
    let response: Response;
    try {
      response = await fetch(TURNSTILE_VERIFY_URL, {
        method: 'POST',
        body: new URLSearchParams({
          secret:
            this.read('TURNSTILE_SECRET_KEY') || TURNSTILE_TEST_SECRET_KEY,
          response: token,
        }),
        signal: AbortSignal.timeout(TURNSTILE_TIMEOUT_MS),
      });
      if (response.ok) {
        return (await response.json()) as Verdict | null;
      }
    } catch (error) {
      throw this.unavailable([], (error as Error).name);
    }
    throw this.unavailable([], `status ${response.status}`);
  }

  private unavailable(
    codes: unknown[],
    reason = 'no error code',
  ): ChallengeUnavailableException {
    const named = codes.filter(
      (code): code is string =>
        typeof code === 'string' && ERROR_CODE_PATTERN.test(code),
    );
    this.logger.error(
      `Turnstile verification unavailable: ${named.join(', ') || reason}`,
    );
    return new ChallengeUnavailableException();
  }

  private read(key: string): string | undefined {
    return this.config.get<string>(key)?.trim();
  }
}
