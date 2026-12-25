export type GithubFailure =
  'blocked' | 'rate_limited' | 'timeout' | 'unavailable';

export class GithubRequestError extends Error {
  constructor(
    readonly reason: GithubFailure,
    readonly detail: string,
    readonly status?: number,
    readonly retryAfterMs?: number,
  ) {
    super(detail);
  }
}
