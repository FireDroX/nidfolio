import type { LinkKind } from '../entities/link.entity.js';
import {
  LINK_LABEL_MAX_LENGTH,
  LINK_URL_MAX_LENGTH,
  LINKS_MAX_COUNT,
} from '../profile.constants.js';

export class LinkDto {
  kind: LinkKind;
  label: string;
  url: string;
}

export class ReplaceLinksDto {
  links: LinkDto[];
}

export const REPLACE_LINKS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['links'],
  properties: {
    links: {
      type: 'array',
      maxItems: LINKS_MAX_COUNT,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'label', 'url'],
        properties: {
          kind: {
            type: 'string',
            enum: [
              'github',
              'linkedin',
              'website',
              'other',
            ] satisfies LinkKind[],
          },
          label: {
            type: 'string',
            minLength: 1,
            maxLength: LINK_LABEL_MAX_LENGTH,
          },
          url: { type: 'string', minLength: 1, maxLength: LINK_URL_MAX_LENGTH },
        },
      },
    },
  },
};
