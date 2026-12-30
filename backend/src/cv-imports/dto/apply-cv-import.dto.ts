import { PATH_STEP_PROPERTIES } from '../../portfolios/dto/create-path-step.dto.js';
import { PATH_STEPS_MAX_COUNT } from '../../portfolios/path.constants.js';
import { LINKS_MAX_COUNT } from '../../portfolios/profile.constants.js';
import { PROJECT_PROPERTIES } from '../../projects/dto/create-project.dto.js';
import { PROJECTS_MAX_COUNT } from '../cv-imports.constants.js';

const REPLACEABLE_SECTIONS = ['profile', 'path', 'skills'] as const;

const INDEX = { type: 'integer', minimum: 0 };

export class ApplyCvImportDto {
  proposalExpiresAt: string;
  replace?: (typeof REPLACEABLE_SECTIONS)[number][];
  links?: number[];
  projects?: { index: number; demoUrl?: string }[];
  places?: { index: number; place: string }[];
}

export const APPLY_CV_IMPORT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['proposalExpiresAt'],
  properties: {
    proposalExpiresAt: { type: 'string', maxLength: 30 },
    replace: {
      type: 'array',
      uniqueItems: true,
      maxItems: REPLACEABLE_SECTIONS.length,
      items: { type: 'string', enum: REPLACEABLE_SECTIONS },
    },
    links: {
      type: 'array',
      uniqueItems: true,
      maxItems: LINKS_MAX_COUNT,
      items: INDEX,
    },
    projects: {
      type: 'array',
      maxItems: PROJECTS_MAX_COUNT,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['index'],
        properties: { index: INDEX, demoUrl: PROJECT_PROPERTIES.demoUrl },
      },
    },
    places: {
      type: 'array',
      maxItems: PATH_STEPS_MAX_COUNT,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['index', 'place'],
        properties: { index: INDEX, place: PATH_STEP_PROPERTIES.place },
      },
    },
  },
};
