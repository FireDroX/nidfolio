export class UsernameAvailabilityQueryDto {
  username: string;
}

export const USERNAME_AVAILABILITY_QUERY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['username'],
  properties: {
    username: { type: 'string' },
  },
};
