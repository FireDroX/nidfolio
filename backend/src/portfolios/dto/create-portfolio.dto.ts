export class CreatePortfolioDto {
  username: string;
  template: string;
}

export const CREATE_PORTFOLIO_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['username', 'template'],
  properties: {
    username: { type: 'string', maxLength: 30 },
    template: { type: 'string', maxLength: 40 },
  },
};
