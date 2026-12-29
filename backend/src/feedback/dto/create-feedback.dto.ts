export class CreateFeedbackDto {
  message: string;
  page: string;
  browser?: string;
  system?: string;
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
    browser: {
      type: 'string',
      pattern: String.raw`^(Chrome|Edge|Firefox|Opera|Safari|Samsung Internet)( [1-9]\d{0,3})?$`,
    },
    system: {
      type: 'string',
      enum: [
        'Android',
        'ChromeOS',
        'iOS',
        'iPadOS',
        'Linux',
        'macOS',
        'Windows',
      ],
    },
  },
};
