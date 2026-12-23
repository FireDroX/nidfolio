import type { PathStepKind } from '../entities/path-step.entity.js';
import {
  STEP_DESCRIPTION_MAX_LENGTH,
  STEP_PLACE_MAX_LENGTH,
  STEP_TITLE_MAX_LENGTH,
  TECHNOLOGY_MAX_LENGTH,
} from '../path.constants.js';
import { NO_CONTROL_CHARACTER, plainText, translatedText } from './schemas.js';
import type { TranslatedTextChanges } from './update-profile.dto.js';

const PATH_STEP_KINDS: PathStepKind[] = ['education', 'experience', 'next'];

const DATE = { type: ['string', 'null'] };

export const PATH_STEP_PROPERTIES = {
  kind: { type: 'string', enum: PATH_STEP_KINDS },
  title: translatedText(STEP_TITLE_MAX_LENGTH, NO_CONTROL_CHARACTER),
  place: plainText(STEP_PLACE_MAX_LENGTH),
  startedOn: DATE,
  endedOn: DATE,
  description: {
    ...translatedText(STEP_DESCRIPTION_MAX_LENGTH),
    type: ['object', 'null'],
  },
  stack: { type: 'array', items: plainText(TECHNOLOGY_MAX_LENGTH) },
};

export class CreatePathStepDto {
  kind: PathStepKind;
  title: TranslatedTextChanges;
  place: string;
  startedOn?: string | null;
  endedOn?: string | null;
  description?: TranslatedTextChanges | null;
  stack?: string[];
}

export const CREATE_PATH_STEP_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['kind', 'title', 'place'],
  properties: PATH_STEP_PROPERTIES,
};
