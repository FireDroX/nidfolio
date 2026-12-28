import {
  ArgumentsHost,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import type { ErrorTrackerService } from '../../monitoring/services/error-tracker.service.js';
import { HttpExceptionFilter } from './http-exception.filter.js';

function answer(exception: unknown): [number, unknown] {
  let status = 0;
  let body: unknown;
  const response = {
    status: (code: number) => {
      status = code;
      return response;
    },
    json: (value: unknown) => {
      body = value;
      return response;
    },
  };
  HttpExceptionFilter.respond(exception, response as unknown as Response);
  return [status, body];
}

describe('HttpExceptionFilter', () => {
  let logged: unknown[][];

  beforeEach(() => {
    logged = [];
    vi.spyOn(Logger.prototype, 'error').mockImplementation((...args) => {
      logged.push(args);
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['a client error', new BadRequestException('no'), 0],
    [
      'an exposed client error',
      Object.assign(new Error('no'), { status: 413, expose: true }),
      0,
    ],
    ['an unexpected error', new TypeError('boom'), 1],
  ])(
    'hands %s to error tracking when unexpected',
    (_case, exception, calls) => {
      const captureUnexpected = vi.fn();
      const response = { status: () => response, json: () => response };
      const request = { method: 'GET', route: { path: '/api/things/:id' } };
      const host = {
        switchToHttp: () => ({
          getRequest: () => request,
          getResponse: () => response,
        }),
      } as unknown as ArgumentsHost;
      new HttpExceptionFilter({
        captureUnexpected,
      } as unknown as ErrorTrackerService).catch(exception, host);
      expect(captureUnexpected.mock.calls).toEqual(
        calls ? [[exception, 'GET /api/things/:id']] : [],
      );
    },
  );

  it('never repeats the message of an unexpected error', () => {
    const error = new Error("Table 'users' doesn't exist");
    error.name = 'QueryFailedError';
    expect(answer(error)).toEqual([500, { error: 'Internal server error' }]);
    expect(logged).toEqual([['Unexpected error: QueryFailedError']]);
  });

  it('hides a client status that is not meant to be exposed', () => {
    const error = Object.assign(new Error('internal detail'), { status: 404 });
    expect(answer(error)).toEqual([500, { error: 'Internal server error' }]);
  });

  it('keeps the message of an exposed client error', () => {
    const error = Object.assign(new Error('request entity too large'), {
      status: 413,
      expose: true,
    });
    expect(answer(error)).toEqual([413, { error: 'request entity too large' }]);
    expect(logged).toEqual([]);
  });

  it('keeps the message of an HTTP exception', () => {
    expect(answer(new BadRequestException('Name is too long'))).toEqual([
      400,
      { error: 'Name is too long' },
    ]);
    expect(answer(new InternalServerErrorException('Try again'))).toEqual([
      500,
      { error: 'Try again' },
    ]);
    expect(logged).toEqual([]);
  });

  it('names the field of an HTTP exception that has one', () => {
    const exception = new BadRequestException({
      message: 'Invalid field',
      field: 'username',
    });
    expect(answer(exception)).toEqual([
      400,
      { error: 'Invalid field', field: 'username' },
    ]);
  });

  it('gives the code and the file of an HTTP exception that has them', () => {
    const exception = new BadRequestException({
      message: 'This type of file is not allowed: run.exe',
      field: 'file',
      code: 'forbidden_file_type',
      file: 'run.exe',
    });
    expect(answer(exception)).toEqual([
      400,
      {
        error: 'This type of file is not allowed: run.exe',
        field: 'file',
        code: 'forbidden_file_type',
        file: 'run.exe',
      },
    ]);
  });

  it.each([
    new BadRequestException({ message: 'no', code: 42, file: ['a'] }),
    Object.assign(new Error('no'), {
      status: 400,
      expose: true,
      code: 'ERR_STREAM',
      file: '/tmp/upload',
    }),
  ])('adds no code nor file otherwise', (exception) => {
    const [, body] = answer(exception);
    expect(JSON.parse(JSON.stringify(body))).toEqual({ error: 'no' });
  });

  it('lists what is missing', () => {
    const exception = new ConflictException({
      message: 'Not ready',
      missing: ['headline'],
    });
    expect(answer(exception)).toEqual([
      409,
      { error: 'Not ready', missing: ['headline'] },
    ]);
  });

  it.each(['headline', ['headline', 42]])(
    'drops %j as a list of what is missing',
    (missing) => {
      const [, body] = answer(
        new ConflictException({ message: 'Not ready', missing }),
      );
      expect(JSON.parse(JSON.stringify(body))).toEqual({ error: 'Not ready' });
    },
  );

  it.each([
    new BadRequestException({ message: 'Invalid field', field: 42 }),
    Object.assign(new Error('Invalid field'), {
      status: 400,
      expose: true,
      field: 'username',
    }),
  ])('adds no field otherwise', (exception) => {
    const [, body] = answer(exception);
    expect(JSON.parse(JSON.stringify(body))).toEqual({
      error: 'Invalid field',
    });
  });
});
