import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { User } from '../../users/entities/user.entity.js';
import type { AuthenticatedRequest } from '../guards/session.guard.js';

export const CurrentAccount = createParamDecorator(
  (_data: unknown, context: ExecutionContext): User =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().account!,
);
