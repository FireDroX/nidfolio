import type { CreateBundleProjectDto } from './create-project.dto.js';

const MAX_FOLDER_LENGTH = 255;

export class ReplaceFromRepositoryDto {
  repositoryId: number;
  folder: string;
}

export class CreateFromRepositoryDto extends ReplaceFromRepositoryDto {
  project: CreateBundleProjectDto;
}

const SOURCE_PROPERTIES = {
  repositoryId: {
    type: 'integer',
    minimum: 1,
    maximum: Number.MAX_SAFE_INTEGER,
  },
  folder: { type: 'string', maxLength: MAX_FOLDER_LENGTH },
};

export const REPLACE_FROM_REPOSITORY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['repositoryId', 'folder'],
  properties: SOURCE_PROPERTIES,
};

export const CREATE_FROM_REPOSITORY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['project', 'repositoryId', 'folder'],
  properties: { project: { type: 'object' }, ...SOURCE_PROPERTIES },
};
