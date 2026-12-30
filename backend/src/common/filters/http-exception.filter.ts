import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { transactionOf } from '../../monitoring/error-event.js';
import type { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import { ErrorResponseDto } from '../dto/error-response.dto.js';
import { TooManyRequestsException } from '../exceptions/rate-limits/too-many-requests.exception.js';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private static readonly logger = new Logger(HttpExceptionFilter.name);

  constructor(private readonly tracker: ErrorTrackerService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    if (HttpExceptionFilter.statusOf(exception) >= 500) {
      this.tracker.captureUnexpected(
        exception,
        transactionOf(http.getRequest<Request>()),
      );
    }
    HttpExceptionFilter.respond(exception, http.getResponse<Response>());
  }

  static respond(exception: unknown, response: Response): void {
    if (
      exception instanceof UnauthorizedException ||
      exception instanceof ForbiddenException
    ) {
      response.status(exception.getStatus()).json(exception.getResponse());
      return;
    }

    if (
      exception instanceof TooManyRequestsException &&
      exception.retryAfterSeconds !== undefined
    ) {
      response.setHeader('Retry-After', exception.retryAfterSeconds);
    }
    const status = HttpExceptionFilter.statusOf(exception);
    if (status >= 500 && !(exception instanceof HttpException)) {
      const name =
        exception instanceof Error ? exception.name : typeof exception;
      HttpExceptionFilter.logger.error(`Unexpected error: ${name}`);
    }
    const body: ErrorResponseDto = {
      error: HttpExceptionFilter.extractMessage(exception),
      field: HttpExceptionFilter.extractText(exception, 'field'),
      code: HttpExceptionFilter.extractText(exception, 'code'),
      file: HttpExceptionFilter.extractText(exception, 'file'),
      missing: HttpExceptionFilter.extractMissing(exception),
    };
    response.status(status).json(body);
  }

  static statusOf(exception: unknown): number {
    if (exception instanceof HttpException) {
      return exception.getStatus();
    }
    if (HttpExceptionFilter.isExposedClientError(exception)) {
      return exception.status;
    }
    return HttpStatus.INTERNAL_SERVER_ERROR;
  }

  private static isExposedClientError(
    exception: unknown,
  ): exception is Error & { status: number } {
    if (!(exception instanceof Error)) {
      return false;
    }
    const { status, expose } = exception as Error & {
      status?: unknown;
      expose?: unknown;
    };
    return (
      expose === true &&
      typeof status === 'number' &&
      status >= 400 &&
      status < 500
    );
  }

  private static extractText(
    exception: unknown,
    key: 'field' | 'code' | 'file',
  ): string | undefined {
    const value = HttpExceptionFilter.detailOf(exception, key);
    return typeof value === 'string' ? value : undefined;
  }

  private static extractMissing(exception: unknown): string[] | undefined {
    const missing = HttpExceptionFilter.detailOf(exception, 'missing');
    return Array.isArray(missing) &&
      missing.every((item) => typeof item === 'string')
      ? missing
      : undefined;
  }

  private static detailOf(exception: unknown, key: string): unknown {
    if (!(exception instanceof HttpException)) {
      return undefined;
    }
    const exceptionResponse = exception.getResponse();
    return typeof exceptionResponse === 'object'
      ? (exceptionResponse as Record<string, unknown>)[key]
      : undefined;
  }

  private static extractMessage(exception: unknown): string {
    if (exception instanceof HttpException) {
      const exceptionResponse = exception.getResponse();
      if (typeof exceptionResponse === 'string') {
        return exceptionResponse;
      }
      if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const { message } = exceptionResponse as Record<string, unknown>;
        if (Array.isArray(message)) {
          return message.join(', ');
        }
        if (typeof message === 'string') {
          return message;
        }
      }
      return exception.message;
    }
    return HttpExceptionFilter.isExposedClientError(exception)
      ? exception.message
      : 'Internal server error';
  }
}
