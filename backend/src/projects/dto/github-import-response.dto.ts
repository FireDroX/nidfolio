import type { ProjectResponseDto } from './project-response.dto.js';

export type GithubImportResultDto =
  | { id: number; status: number; project: ProjectResponseDto }
  | { id: number; status: number; error: string };

export class GithubImportResponseDto {
  results: GithubImportResultDto[];
  error?: string;
}
