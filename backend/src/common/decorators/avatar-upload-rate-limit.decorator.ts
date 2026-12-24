import { SetMetadata } from '@nestjs/common';

export const AVATAR_UPLOAD_RATE_LIMIT = 'avatarUpload';

export const AvatarUploadRateLimit = () =>
  SetMetadata(AVATAR_UPLOAD_RATE_LIMIT, true);
