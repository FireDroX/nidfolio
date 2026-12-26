import { SetMetadata } from '@nestjs/common';

export const REQUIRED_SITE_ORIGIN = 'requiredSiteOrigin';

export const RequireSiteOrigin = () => SetMetadata(REQUIRED_SITE_ORIGIN, true);
