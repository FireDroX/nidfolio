import type { PathStepKind } from '../entities/path-step.entity.js';
import { PATH_STEP_PROPERTIES } from './create-path-step.dto.js';
import type { TranslatedTextChanges } from './update-profile.dto.js';

export class UpdatePathStepDto {
  kind?: PathStepKind;
  title?: TranslatedTextChanges;
  place?: string;
  startedOn?: string | null;
  endedOn?: string | null;
  description?: TranslatedTextChanges | null;
  stack?: string[];
}

export const UPDATE_PATH_STEP_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  properties: PATH_STEP_PROPERTIES,
};
