import { InvalidRequestException } from '../validation/invalid-request.exception.js';

export class StepDatesOutOfOrderException extends InvalidRequestException {
  constructor() {
    super('End date is before the start date', 'endedOn');
  }
}
