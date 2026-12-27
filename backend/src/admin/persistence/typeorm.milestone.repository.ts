import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import type {
  MilestoneRepository,
  MilestoneTotals,
} from './milestone.repository.js';

type Count = string | number;

interface TotalsRow {
  accounts: Count;
  published: Count;
  published_undated: Count;
  median_seconds_to_publish: Count | null;
  link_copied: Count;
  median_seconds_to_link_copy: Count | null;
}

const NO_ACCOUNT: MilestoneTotals = {
  accounts: 0,
  published: 0,
  publishedUndated: 0,
  medianSecondsToPublish: null,
  linkCopied: 0,
  medianSecondsToLinkCopy: null,
};

const TOTALS_QUERY = String.raw`
  SELECT DISTINCT
    COUNT(*) OVER () AS accounts,
    SUM(published) OVER () AS published,
    SUM(published AND first_published_at IS NULL) OVER () AS published_undated,
    MEDIAN(seconds_to_publish) OVER () AS median_seconds_to_publish,
    COUNT(link_copied_at) OVER () AS link_copied,
    MEDIAN(seconds_to_link_copy) OVER () AS median_seconds_to_link_copy
  FROM (
    SELECT
      p.first_published_at,
      p.link_copied_at,
      (
        p.first_published_at IS NOT NULL
        OR COALESCE(p.first_publication_undated, FALSE)
        OR COALESCE(p.status = 'published', FALSE)
      ) AS published,
      IF(p.first_published_at IS NULL, NULL,
        GREATEST(TIMESTAMPDIFF(SECOND, u.created_at, p.first_published_at), 0)
      ) AS seconds_to_publish,
      IF(p.link_copied_at IS NULL, NULL,
        GREATEST(TIMESTAMPDIFF(SECOND, u.created_at, p.link_copied_at), 0)
      ) AS seconds_to_link_copy
    FROM users u
    LEFT JOIN portfolios p ON p.user_id = u.id
  ) AS steps
`;

function toSeconds(value: Count | null): number | null {
  return value === null ? null : Math.round(Number(value));
}

@Injectable()
export class TypeOrmMilestoneRepository implements MilestoneRepository {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async getTotals(): Promise<MilestoneTotals> {
    const [row]: TotalsRow[] = await this.users.query(TOTALS_QUERY);
    if (!row) {
      return NO_ACCOUNT;
    }
    return {
      accounts: Number(row.accounts),
      published: Number(row.published),
      publishedUndated: Number(row.published_undated),
      medianSecondsToPublish: toSeconds(row.median_seconds_to_publish),
      linkCopied: Number(row.link_copied),
      medianSecondsToLinkCopy: toSeconds(row.median_seconds_to_link_copy),
    };
  }
}
