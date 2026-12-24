import { Logger, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ApplicationStartException } from './common/exceptions/startup/application-start.exception.js';
import { StorageCheckFailedException } from './common/exceptions/storage/storage-check-failed.exception.js';
import { startApplication } from './start-application.js';

@Module({
  providers: [
    {
      provide: 'Failing',
      useFactory: () => {
        throw Object.assign(new Error('secret-from-a-vault'), {
          code: 'ECONNREFUSED',
        });
      },
    },
  ],
})
class FailingModule {}

describe('startApplication', () => {
  let written: string;

  beforeEach(() => {
    written = '';
    for (const stream of [process.stdout, process.stderr]) {
      vi.spyOn(stream, 'write').mockImplementation((chunk) => {
        written += String(chunk);
        return true;
      });
    }
  });

  afterEach(() => vi.restoreAllMocks());

  async function failureOf(bootstrap: () => Promise<unknown>): Promise<Error> {
    try {
      await startApplication(bootstrap);
    } catch (error) {
      expect(error).toBeInstanceOf(ApplicationStartException);
      return error as Error;
    }
    throw new Error('the application started');
  }

  it('keeps what Nest logs about a failed bootstrap out', async () => {
    const error = await failureOf(() =>
      NestFactory.createApplicationContext(FailingModule, {
        abortOnError: false,
      }),
    );
    expect(error.message).toBe('Application failed to start: ECONNREFUSED');
    expect(written).not.toMatch(/secret-from-a-vault|ERROR| at /);
  });

  it('says that the object storage check failed', async () => {
    const error = await failureOf(() =>
      Promise.reject(
        new StorageCheckFailedException(
          Object.assign(new Error('secret-from-a-vault'), {
            code: 'SignatureDoesNotMatch',
          }),
        ),
      ),
    );
    expect(error.message).toBe(
      'Application failed to start: object storage check failed with SignatureDoesNotMatch',
    );
  });

  it('logs errors again once started', async () => {
    const logger = new Logger('Spec');
    await startApplication(() => {
      logger.error('during the start');
      return Promise.resolve();
    });
    logger.error('after the start');
    expect(written).not.toContain('during the start');
    expect(written).toContain('after the start');
  });
});
