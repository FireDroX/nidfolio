export class CreateFeedbackDto {
  message: string;
  page: string;
}

export const CREATE_FEEDBACK_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['message', 'page'],
  properties: {
    message: { type: 'string', maxLength: 1000, pattern: String.raw`\S` },
    page: {
      type: 'string',
      maxLength: 200,
      pattern: String.raw`^/(?!/|api(?:/|$))[^\s?#\\\p{C}]*$`,
    },
  },
};
