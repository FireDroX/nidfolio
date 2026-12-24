export class GithubRepositoryResponseDto {
  id: number;
  name: string;
  description: string | null;
  language: string | null;
  url: string;
  fork: boolean;
  pushedAt: string | null;
  imported: boolean;
}

export class GithubRepositoriesResponseDto {
  repositories: GithubRepositoryResponseDto[];
  truncated: boolean;
}
