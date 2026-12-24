export class SuspendPortfolioDto {
  reason: string;
}

export const SUSPEND_PORTFOLIO_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['reason'],
  properties: {
    reason: { type: 'string', maxLength: 500, pattern: String.raw`\S` },
  },
};
