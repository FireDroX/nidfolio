export class DeleteAccountDto {
  confirmation: string;
}

export const DELETE_ACCOUNT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['confirmation'],
  properties: {
    confirmation: { type: 'string', minLength: 1, maxLength: 254 },
  },
};
