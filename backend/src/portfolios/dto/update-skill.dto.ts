import { SKILL_PROPERTIES } from './create-skill.dto.js';

export class UpdateSkillDto {
  category?: string;
  name?: string;
}

export const UPDATE_SKILL_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  properties: SKILL_PROPERTIES,
};
