export class CreatePortfolioDto {
  username: string;
  template: string;
  acceptsTerms: true;
}

export const CREATE_PORTFOLIO_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['username', 'template', 'acceptsTerms'],
  properties: {
    username: { type: 'string', maxLength: 30 },
    template: { type: 'string', maxLength: 40 },
    acceptsTerms: { type: 'boolean', const: true },
  },
};
