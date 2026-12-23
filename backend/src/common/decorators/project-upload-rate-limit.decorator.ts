import { SetMetadata } from '@nestjs/common';

export const PROJECT_UPLOAD_RATE_LIMIT = 'projectUpload';

export const ProjectUploadRateLimit = () =>
  SetMetadata(PROJECT_UPLOAD_RATE_LIMIT, true);
