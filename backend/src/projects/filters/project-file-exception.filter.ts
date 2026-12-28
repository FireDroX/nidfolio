import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { errorReason } from '../../common/error-reason.js';
import { ProjectNotFoundException } from '../../common/exceptions/projects/project-not-found.exception.js';
import { StorageObjectNotFoundException } from '../../common/exceptions/storage/storage-object-not-found.exception.js';
import { transactionOf } from '../../monitoring/error-event.js';
import { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';

@Catch()
@Injectable()
export class ProjectFileExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProjectFileExceptionFilter.name);

  constructor(private readonly tracker: ErrorTrackerService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    if (response.headersSent) {
      response.destroy();
      return;
    }
    const status = this.statusOf(exception);
    if (status >= 500) {
      this.logger.error(
        `A project file could not be served: ${errorReason(exception)}`,
      );
      this.tracker.captureUnexpected(
        exception,
        transactionOf(http.getRequest<Request>()),
      );
    }
    response
      .status(status)
      .set({
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'",
        'X-Content-Type-Options': 'nosniff',
      })
      .type('text')
      .send(this.textOf(status));
  }

  private textOf(status: number): string {
    if (status >= 500) {
      return 'Unavailable';
    }
    return status === 429 ? 'Too many requests' : 'Not found';
  }

  private statusOf(exception: unknown): number {
    if (
      exception instanceof ProjectNotFoundException ||
      exception instanceof StorageObjectNotFoundException
    ) {
      return 404;
    }
    return exception instanceof HttpException ? exception.getStatus() : 500;
  }
}
