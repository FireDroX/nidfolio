import type { LocalizedText } from '../../portfolios/entities/localized-text.js';
import type { ProjectSource, ProjectType } from '../entities/project.entity.js';

export class ProjectResponseDto {
  publicId: string;
  slug: string;
  name: string;
  description: LocalizedText;
  type: ProjectType | null;
  source: ProjectSource;
  stack: string[];
  contributors: string[];
  repoUrl: string | null;
  demoUrl: string | null;
  url: string;
  playable: boolean;
  imageVersion: string | null;
  published: boolean;
  featured: boolean;
  createdAt: Date;
  updatedAt: Date;
}
