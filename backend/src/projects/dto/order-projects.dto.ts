import { PUBLIC_ID_LENGTH } from '../public-id.js';

const MAX_ORDERED_PROJECTS = 1000;

export class OrderProjectsDto {
  projects: string[];
}

export const ORDER_PROJECTS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['projects'],
  properties: {
    projects: {
      type: 'array',
      maxItems: MAX_ORDERED_PROJECTS,
      items: { type: 'string', maxLength: PUBLIC_ID_LENGTH },
    },
  },
};
