import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  Post,
  Query,
  Req,
  Res,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { CurrentAccount } from '../common/decorators/current-account.decorator.js';
import { RateLimit } from '../common/decorators/rate-limit.decorator.js';
import { InvalidSessionException } from '../common/exceptions/auth/invalid-session.exception.js';
import {
  SignInErrorCode,
  SignInException,
} from '../common/exceptions/auth/sign-in.exception.js';
import { SessionGuard } from '../common/guards/session.guard.js';
import { transactionOf } from '../monitoring/error-event.js';
import { ErrorTrackerService } from '../monitoring/services/error-tracker.service.js';
import type { Origins } from '../origins/origins.interface.js';
import { User } from '../users/entities/user.entity.js';
import { UsersService } from '../users/services/users.service.js';
import { AccountResponseDto } from './dto/account-response.dto.js';
import { SignInRateLimitFilter } from './filters/sign-in-rate-limit.filter.js';
import { loginErrorUrl } from './login-error-url.js';
import { SessionCookiesService } from './services/session-cookies.service.js';
import {
  type Session,
  SessionTokensService,
} from './services/session-tokens.service.js';
import { SignInService } from './services/sign-in.service.js';
import {
  ACCESS_TOKEN_COOKIE,
  OAUTH_STATE_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from './session-cookies.js';

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly signInService: SignInService,
    private readonly sessionTokens: SessionTokensService,
    private readonly sessionCookies: SessionCookiesService,
    private readonly usersService: UsersService,
    @Inject('Origins') private readonly origins: Origins,
    private readonly tracker: ErrorTrackerService,
  ) {}

  @Get('github')
  @RateLimit('signIn')
  @UseFilters(SignInRateLimitFilter)
  async github(
    @Query('redirect') redirect: unknown,
    @Res() response: Response,
  ): Promise<void> {
    const { authorizationUrl, stateToken } =
      await this.signInService.start(redirect);
    this.sessionCookies.set(response, OAUTH_STATE_COOKIE, stateToken);
    response.redirect(HttpStatus.FOUND, authorizationUrl);
  }

  @Get('github/callback')
  @RateLimit('signIn')
  @UseFilters(SignInRateLimitFilter)
  async githubCallback(
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    this.sessionCookies.clear(response, OAUTH_STATE_COOKIE);
    try {
      const { session, redirectUrl } = await this.signInService.complete(
        request.query,
        this.sessionCookies.read(request, OAUTH_STATE_COOKIE),
      );
      await this.openSession(response, session);
      response.redirect(HttpStatus.FOUND, redirectUrl);
    } catch (error) {
      response.redirect(
        HttpStatus.FOUND,
        loginErrorUrl(
          this.origins.app,
          this.errorCode(error, transactionOf(request)),
        ),
      );
    }
  }

  @Post('refresh')
  @HttpCode(HttpStatus.NO_CONTENT)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const session = await this.sessionTokens.readSession(
      'refresh',
      this.sessionCookies.read(request, REFRESH_TOKEN_COOKIE),
    );
    const account =
      session === null
        ? null
        : await this.usersService.findBySession(
            session.accountId,
            session.version,
          );
    if (!session || !account) {
      this.closeSession(response);
      throw new InvalidSessionException();
    }
    this.sessionCookies.set(
      response,
      ACCESS_TOKEN_COOKIE,
      await this.sessionTokens.signSession('access', session),
    );
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const sessions = await Promise.all([
      this.sessionTokens.readSession(
        'access',
        this.sessionCookies.read(request, ACCESS_TOKEN_COOKIE),
      ),
      this.sessionTokens.readSession(
        'refresh',
        this.sessionCookies.read(request, REFRESH_TOKEN_COOKIE),
      ),
    ]);
    for (const session of sessions) {
      if (session) {
        await this.usersService.revokeSessions(
          session.accountId,
          session.version,
        );
      }
    }
    this.closeSession(response);
  }

  @Get('me')
  @UseGuards(SessionGuard)
  async me(@CurrentAccount() account: User): Promise<AccountResponseDto> {
    const { id, email, role, plan } = account;
    const oauthAccounts = await this.usersService.findOauthAccounts(id);
    const signInMethods = oauthAccounts.map(({ provider, login }) => ({
      provider,
      login,
    }));
    return { id, email, role, plan, signInMethods };
  }

  private async openSession(
    response: Response,
    session: Session,
  ): Promise<void> {
    const [accessToken, refreshToken] = await Promise.all([
      this.sessionTokens.signSession('access', session),
      this.sessionTokens.signSession('refresh', session),
    ]);
    this.sessionCookies.set(response, ACCESS_TOKEN_COOKIE, accessToken);
    this.sessionCookies.set(response, REFRESH_TOKEN_COOKIE, refreshToken);
  }

  private closeSession(response: Response): void {
    this.sessionCookies.clear(response, ACCESS_TOKEN_COOKIE);
    this.sessionCookies.clear(response, REFRESH_TOKEN_COOKIE);
  }

  private errorCode(error: unknown, transaction: string): SignInErrorCode {
    if (error instanceof SignInException) {
      return error.code;
    }
    this.logger.error(
      `server_error: ${error instanceof Error ? error.name : typeof error}`,
    );
    this.tracker.captureUnexpected(error, transaction);
    return 'server_error';
  }
}
