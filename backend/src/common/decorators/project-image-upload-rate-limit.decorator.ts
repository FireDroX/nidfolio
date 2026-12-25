import { SetMetadata } from '@nestjs/common';

export const PROJECT_IMAGE_UPLOAD_RATE_LIMIT = 'projectImageUpload';

export const ProjectImageUploadRateLimit = () =>
  SetMetadata(PROJECT_IMAGE_UPLOAD_RATE_LIMIT, true);
