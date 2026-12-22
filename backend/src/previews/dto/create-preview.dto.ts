export class CreatePreviewDto {
  template?: string;
  config?: Record<string, unknown>;
}

export const CREATE_PREVIEW_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    template: { type: 'string', maxLength: 40 },
    config: { type: 'object' },
  },
};
