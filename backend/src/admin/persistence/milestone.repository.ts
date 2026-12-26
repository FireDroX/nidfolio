export interface MilestoneTotals {
  accounts: number;
  published: number;
  publishedUndated: number;
  medianSecondsToPublish: number | null;
  linkCopied: number;
  medianSecondsToLinkCopy: number | null;
}

export interface MilestoneRepository {
  getTotals(): Promise<MilestoneTotals>;
}
