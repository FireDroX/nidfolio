import {
  SKILL_CATEGORY_MAX_LENGTH,
  SKILL_NAME_MAX_LENGTH,
} from '../path.constants.js';
import { plainText } from './schemas.js';

export const SKILL_PROPERTIES = {
  category: plainText(SKILL_CATEGORY_MAX_LENGTH),
  name: plainText(SKILL_NAME_MAX_LENGTH),
};

export class CreateSkillDto {
  category: string;
  name: string;
}

export const CREATE_SKILL_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['category', 'name'],
  properties: SKILL_PROPERTIES,
};
