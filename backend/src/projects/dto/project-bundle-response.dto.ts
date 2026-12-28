import type { ArchiveWarning } from '../../archives/archives.interface.js';
import type { ProjectResponseDto } from './project-response.dto.js';

export class ProjectBundleResponseDto {
  project: ProjectResponseDto;
  warnings: ArchiveWarning[];
  ignored: string[];
}
