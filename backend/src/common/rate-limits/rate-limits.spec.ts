import { readFileSync } from 'node:fs';
import path from 'node:path';
import { RATE_LIMITS, type RateLimit } from './rate-limits.js';

const SPEC = path.resolve(import.meta.dirname, '../../../../docs/spec.md');
const HEADER = '| Usage | Limite | Par | Code |';
const ROW =
  /^\| [^|]+ \| ([\d ]+) par (minute|heure) \| ([^|]+) \| `(\w+)` \|$/;
const WINDOWS: Record<string, number> = { minute: 60_000, heure: 3_600_000 };
const SUBJECTS: Record<string, RateLimit['by']> = {
  compte: 'account',
  adresse: 'address',
};

function readDocumentedLimits(): [string, RateLimit][] {
  const lines = readFileSync(SPEC, 'utf8').split(/\r?\n/);
  const start = lines.indexOf(HEADER);
  expect(start).toBeGreaterThan(-1);
  const end = lines.indexOf('', start);
  return lines.slice(start + 2, end).map((line) => {
    const match = ROW.exec(line);
    expect(match, line).not.toBeNull();
    const [, limit, window, subject, name] = match!;
    return [
      name,
      {
        limit: Number(limit.replaceAll(' ', '')),
        windowMs: WINDOWS[window],
        by: SUBJECTS[subject],
      },
    ];
  });
}

describe('rate limits', () => {
  it('are the ones of the table of the specification', () => {
    const documented = readDocumentedLimits();
    expect(documented).toHaveLength(Object.keys(RATE_LIMITS).length);
    expect(Object.fromEntries(documented)).toEqual(RATE_LIMITS);
  });
});
