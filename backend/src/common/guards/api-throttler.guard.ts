import { ExecutionContext, Injectable } from '@nestjs/common';
import {
  ThrottlerGuard,
  ThrottlerModuleOptions,
  ThrottlerRequest,
} from '@nestjs/throttler';
import type { Request } from 'express';
import { ACCOUNT_DELETION_RATE_LIMIT } from '../decorators/account-deletion-rate-limit.decorator.js';
import { AVATAR_UPLOAD_RATE_LIMIT } from '../decorators/avatar-upload-rate-limit.decorator.js';
import { GITHUB_FOLDERS_RATE_LIMIT } from '../decorators/github-folders-rate-limit.decorator.js';
import { GITHUB_IMPORT_RATE_LIMIT } from '../decorators/github-import-rate-limit.decorator.js';
import { PROJECT_IMAGE_UPLOAD_RATE_LIMIT } from '../decorators/project-image-upload-rate-limit.decorator.js';
import { PROJECT_UPLOAD_RATE_LIMIT } from '../decorators/project-upload-rate-limit.decorator.js';
import { REPORT_RATE_LIMIT } from '../decorators/report-rate-limit.decorator.js';
import { SIGN_IN_RATE_LIMIT } from '../decorators/sign-in-rate-limit.decorator.js';
import { USERNAME_CHECK_RATE_LIMIT } from '../decorators/username-check-rate-limit.decorator.js';
import { VIEW_RATE_LIMIT } from '../decorators/view-rate-limit.decorator.js';
import { isApiRequest } from '../is-api-request.js';

export const RATE_LIMITS: ThrottlerModuleOptions = {
  errorMessage: 'Too many requests',
  throttlers: [
    { name: 'default', ttl: 60_000, limit: 300 },
    { name: SIGN_IN_RATE_LIMIT, ttl: 60_000, limit: 20 },
    { name: USERNAME_CHECK_RATE_LIMIT, ttl: 60_000, limit: 60 },
    { name: ACCOUNT_DELETION_RATE_LIMIT, ttl: 60_000, limit: 5 },
    { name: PROJECT_UPLOAD_RATE_LIMIT, ttl: 60_000, limit: 10 },
    { name: AVATAR_UPLOAD_RATE_LIMIT, ttl: 60_000, limit: 10 },
    { name: PROJECT_IMAGE_UPLOAD_RATE_LIMIT, ttl: 60_000, limit: 10 },
    { name: GITHUB_IMPORT_RATE_LIMIT, ttl: 60_000, limit: 10 },
    { name: GITHUB_FOLDERS_RATE_LIMIT, ttl: 60_000, limit: 30 },
    { name: VIEW_RATE_LIMIT, ttl: 60_000, limit: 60 },
    { name: REPORT_RATE_LIMIT, ttl: 60_000, limit: 5 },
  ],
};

@Injectable()
export class ApiThrottlerGuard extends ThrottlerGuard {
  protected handleRequest(props: ThrottlerRequest): Promise<boolean> {
    const { name = 'default' } = props.throttler;
    const applies =
      name === 'default'
        ? isApiRequest(props.context.switchToHttp().getRequest<Request>())
        : this.reflector.get<boolean>(name, props.context.getHandler());
    return applies ? super.handleRequest(props) : Promise.resolve(true);
  }

  protected generateKey(
    _context: ExecutionContext,
    tracker: string,
    throttlerName: string,
  ): string {
    return `${throttlerName}:${tracker}`;
  }
}
