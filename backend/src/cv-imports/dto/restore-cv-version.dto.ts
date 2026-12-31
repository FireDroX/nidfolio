export class RestoreCvVersionDto {
  discardChanges?: boolean;
}

export const RESTORE_CV_VERSION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: { discardChanges: { type: 'boolean' } },
};
