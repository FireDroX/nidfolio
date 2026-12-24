export class UpdateAppearanceDto {
  template?: string;
  config?: Record<string, unknown>;
}

export const UPDATE_APPEARANCE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  properties: {
    template: { type: 'string', maxLength: 40 },
    config: { type: 'object' },
  },
};
