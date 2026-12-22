import type { LocalizedText } from '../../portfolios/entities/localized-text.js';
import type { ProjectType } from '../entities/project.entity.js';
import { NULLABLE_DEMO_URL, PROJECT_PROPERTIES } from './create-project.dto.js';

export class UpdateProjectDto {
  name?: string;
  slug?: string;
  description?: LocalizedText;
  type?: ProjectType | null;
  stack?: string[];
  contributors?: string[];
  repoUrl?: string | null;
  demoUrl?: string | null;
  published?: boolean;
  featured?: boolean;
}

export const UPDATE_PROJECT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  properties: { ...PROJECT_PROPERTIES, demoUrl: NULLABLE_DEMO_URL },
};
