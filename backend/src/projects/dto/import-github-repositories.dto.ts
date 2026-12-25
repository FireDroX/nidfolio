const MAX_IMPORTED_REPOSITORIES = 30;

export class ImportGithubRepositoriesDto {
  repositories: number[];
}

export const IMPORT_GITHUB_REPOSITORIES_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['repositories'],
  properties: {
    repositories: {
      type: 'array',
      minItems: 1,
      maxItems: MAX_IMPORTED_REPOSITORIES,
      uniqueItems: true,
      items: {
        type: 'integer',
        minimum: 1,
        maximum: Number.MAX_SAFE_INTEGER,
      },
    },
  },
};
