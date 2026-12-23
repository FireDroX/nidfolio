import type { Theme } from '../../rendering/theme/theme.interface.js';

export type TemplateDefaultsDto = Pick<Theme, 'mode' | 'colors' | 'fonts'>;

export class TemplateResponseDto {
  slug: string;
  name: string;
  defaults: TemplateDefaultsDto;
}
