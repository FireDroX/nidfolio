import type { PipeTransform } from '@nestjs/common';
import {
  Ajv2020,
  type ErrorObject,
  type ValidateFunction,
} from 'ajv/dist/2020.js';
import { InvalidRequestException } from '../exceptions/validation/invalid-request.exception.js';

const ajv = new Ajv2020();

export class SchemaValidationPipe<T> implements PipeTransform<unknown, T> {
  private readonly isValid: ValidateFunction<T>;

  constructor(schema: object) {
    this.isValid = ajv.compile<T>(schema);
  }

  transform(value: unknown): T {
    const input = value === undefined ? {} : value;
    if (this.isValid(input)) {
      return input;
    }
    throw toException(this.isValid.errors![0]);
  }
}

function toException({
  keyword,
  params,
  instancePath,
}: ErrorObject): InvalidRequestException {
  if (keyword === 'additionalProperties') {
    return new InvalidRequestException(
      'Unknown field',
      String(params.additionalProperty),
    );
  }
  if (keyword === 'required') {
    return new InvalidRequestException(
      'Missing field',
      String(params.missingProperty),
    );
  }
  const [, field] = instancePath.split('/');
  return field === undefined
    ? new InvalidRequestException('Invalid request')
    : new InvalidRequestException('Invalid field', field);
}
