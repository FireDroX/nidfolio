import { UPDATE_APPEARANCE_SCHEMA } from '../../portfolios/dto/update-appearance.dto.js';

export class CreatePreviewDto {
  template?: string;
  config?: Record<string, unknown>;
}

export const CREATE_PREVIEW_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: UPDATE_APPEARANCE_SCHEMA.properties,
};
