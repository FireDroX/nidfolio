import type { LookingFor } from '../entities/portfolio.entity.js';
import {
  DURATION_MAX_MONTHS,
  DURATION_MIN_MONTHS,
} from '../profile.constants.js';

export class UpdateAvailabilityDto {
  lookingFor: LookingFor;
  availableFrom?: string | null;
  durationMonths?: number | null;
}

export const UPDATE_AVAILABILITY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['lookingFor'],
  properties: {
    lookingFor: {
      type: 'string',
      enum: [
        'internship',
        'apprenticeship',
        'job',
        'freelance',
      ] satisfies LookingFor[],
    },
    availableFrom: { type: ['string', 'null'] },
    durationMonths: {
      type: ['integer', 'null'],
      minimum: DURATION_MIN_MONTHS,
      maximum: DURATION_MAX_MONTHS,
    },
  },
};
