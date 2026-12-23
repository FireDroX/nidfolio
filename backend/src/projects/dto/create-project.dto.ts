import { SLUG_PATTERN } from '../../common/variables.global.js';
import {
  LOCALES,
  type LocalizedText,
} from '../../portfolios/entities/localized-text.js';
import type { ProjectType } from '../entities/project.entity.js';
import { SLUG_LENGTH } from '../project-slug.js';

const NAME_LENGTH = 120;
const DESCRIPTION_LENGTH = 5000;
const URL_LENGTH = 500;
const MAX_TECHNOLOGIES = 20;
const TECHNOLOGY_LENGTH = 40;
const MAX_CONTRIBUTORS = 20;
const CONTRIBUTOR_LENGTH = 80;
const PLAIN_TEXT = String.raw`^(?=.*\S)[^\p{Cc}\p{Cs}]+$`;
const WELL_FORMED = String.raw`^[^\p{Cs}]*$`;
const WEB_ADDRESS = String.raw`^https://[^\s\p{Cc}\\]+$`;

function text(maxLength: number) {
  return { type: 'string', minLength: 1, maxLength, pattern: PLAIN_TEXT };
}

function webAddress(type: string | string[]) {
  return { type, maxLength: URL_LENGTH, pattern: WEB_ADDRESS };
}

export const PROJECT_PROPERTIES = {
  name: text(NAME_LENGTH),
  slug: {
    type: 'string',
    maxLength: SLUG_LENGTH,
    pattern: SLUG_PATTERN.source,
  },
  description: {
    type: 'object',
    additionalProperties: false,
    properties: Object.fromEntries(
      LOCALES.map((locale) => [
        locale,
        {
          type: 'string',
          maxLength: DESCRIPTION_LENGTH,
          pattern: WELL_FORMED,
        },
      ]),
    ),
  },
  type: { enum: ['game', 'webapp', 'tool', null] },
  stack: {
    type: 'array',
    maxItems: MAX_TECHNOLOGIES,
    items: text(TECHNOLOGY_LENGTH),
  },
  contributors: {
    type: 'array',
    maxItems: MAX_CONTRIBUTORS,
    items: text(CONTRIBUTOR_LENGTH),
  },
  repoUrl: webAddress(['string', 'null']),
  demoUrl: webAddress('string'),
  published: { type: 'boolean' },
  featured: { type: 'boolean' },
};

export const NULLABLE_DEMO_URL = webAddress(['string', 'null']);

export class CreateProjectDto {
  source: 'link';
  name: string;
  demoUrl: string;
  slug?: string;
  description?: LocalizedText;
  type?: ProjectType | null;
  stack?: string[];
  contributors?: string[];
  repoUrl?: string | null;
  published?: boolean;
  featured?: boolean;
}

export const CREATE_PROJECT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['source', 'name', 'demoUrl'],
  properties: { source: { enum: ['link'] }, ...PROJECT_PROPERTIES },
};

export type CreateBundleProjectDto = Omit<
  CreateProjectDto,
  'source' | 'demoUrl'
> & { demoUrl?: string };

export const CREATE_BUNDLE_PROJECT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['name'],
  properties: PROJECT_PROPERTIES,
};
