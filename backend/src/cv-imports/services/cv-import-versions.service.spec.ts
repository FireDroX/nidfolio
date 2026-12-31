import { CvImportedContentChangedException } from '../../common/exceptions/cv-imports/cv-imported-content-changed.exception.js';
import { CvPreviousVersionNotFoundException } from '../../common/exceptions/cv-imports/cv-previous-version-not-found.exception.js';
import { CvProposalNotFoundException } from '../../common/exceptions/cv-imports/cv-proposal-not-found.exception.js';
import { NothingToImportException } from '../../common/exceptions/cv-imports/nothing-to-import.exception.js';
import { describeImport } from '../cv-import-version.js';
import type { CvPortfolioState } from '../cv-import-version.interface.js';
import type { CvProposal } from '../cv-proposal.interface.js';
import type { CvImportVersion } from '../entities/cv-import-version.entity.js';
import type {
  CvImportTarget,
  CvImportVersionRepository,
  PreparedRestore,
} from '../persistence/cv-import-version.repository.js';
import { CvImportVersionsService } from './cv-import-versions.service.js';

const USER = 7;
const NOW = new Date('2026-12-30T12:00:00.750Z');
const APPLIED_AT = new Date('2026-12-30T12:00:00.000Z');
const WEEK_LATER = new Date('2027-01-06T12:00:00.000Z');
const PROPOSAL_EXPIRY = new Date('2026-12-31T08:00:00.000Z');
const SKILLS = [{ category: 'Web', name: 'Rust' }];
const PROPOSAL = {
  profile: { headline: null, bio: null, about: null, location: null },
  links: [],
  path: [],
  skills: SKILLS,
  projects: [],
  toReview: [],
} as CvProposal;

const state = (changes: object = {}) =>
  ({
    portfolio: { defaultLocale: 'fr' },
    links: [],
    pathSteps: [],
    skills: [],
    projects: [],
    ...changes,
  }) as unknown as CvPortfolioState;

describe('CvImportVersionsService', () => {
  const find = vi.fn<CvImportVersionRepository['find']>();
  const findVersion = vi.fn<CvImportVersionRepository['findVersion']>();
  let target: CvImportTarget;
  let current: CvPortfolioState;
  let version: CvImportVersion | null;
  let restored: PreparedRestore | undefined;
  let now: Date;
  let service: CvImportVersionsService;

  const apply = (changes: object = {}) =>
    service.apply(USER, {
      proposalExpiresAt: PROPOSAL_EXPIRY.toISOString(),
      replace: ['skills'],
      ...changes,
    });

  beforeEach(() => {
    vi.resetAllMocks();
    now = NOW;
    restored = undefined;
    target = {
      stored: {
        userId: USER,
        lastCallAt: NOW,
        proposal: PROPOSAL,
        expiresAt: PROPOSAL_EXPIRY,
      },
      state: state(),
      plan: { maxProjects: 3 } as CvImportTarget['plan'],
    };
    const after = state({
      skills: SKILLS,
      projects: [
        { id: 1, publicId: 'kept', imageKey: 'key', bundleKey: null },
        { id: 2, publicId: 'added', imageKey: null, bundleKey: null },
      ].map((project) => ({
        ...project,
        description: {},
        stack: [],
        contributors: [],
      })),
    });
    const { content, applied } = describeImport(state(), after, {
      skills: SKILLS,
      projects: [{ publicId: 'kept' }, { publicId: 'added' }] as never,
    });
    version = {
      userId: USER,
      appliedAt: APPLIED_AT,
      expiresAt: WEEK_LATER,
      content,
      applied,
    };
    current = after;
    find.mockImplementation(() => Promise.resolve({ version, state: current }));
    findVersion.mockImplementation(() => Promise.resolve(version));
    const repository: Partial<CvImportVersionRepository> = {
      find,
      findVersion,
      apply: (_userId, prepare) =>
        Promise.resolve().then(() => {
          const { describe: toVersion } = prepare(target);
          return toVersion(state({ skills: SKILLS }));
        }),
      restore: (_userId, prepare) =>
        Promise.resolve().then(() => {
          restored = prepare({ version, state: current });
        }),
    };
    service = new CvImportVersionsService(
      repository as CvImportVersionRepository,
      () => now,
    );
  });

  it('keeps the previous version for seven days from the whole second', async () => {
    await expect(apply()).resolves.toStrictEqual({
      appliedAt: APPLIED_AT,
      expiresAt: WEEK_LATER,
      modified: false,
    });
  });

  it.each([
    ['nothing at all', {}],
    ['empty lists', { replace: [], links: [], projects: [] }],
    ['places only', { places: [{ index: 0, place: 'Lyon' }] }],
  ])('refuses %s', async (_, choices) => {
    await expect(
      service.apply(USER, {
        proposalExpiresAt: PROPOSAL_EXPIRY.toISOString(),
        ...choices,
      }),
    ).rejects.toThrow(NothingToImportException);
  });

  it.each([
    ['no import', null],
    ['no proposal', { proposal: null, expiresAt: null }],
    ['an expired proposal', { expiresAt: NOW }],
    ['another proposal', { expiresAt: new Date('2026-12-31T09:00:00.000Z') }],
  ])('finds no proposal with %s', async (_, changes) => {
    target.stored = changes && { ...target.stored!, ...changes };
    await expect(apply()).rejects.toThrow(CvProposalNotFoundException);
  });

  it('says whether the imported content has changed', async () => {
    await expect(service.find(USER)).resolves.toEqual({
      appliedAt: APPLIED_AT,
      expiresAt: WEEK_LATER,
      modified: false,
    });
    current = state();
    await expect(service.find(USER)).resolves.toHaveProperty('modified', true);
  });

  it('counts an expired version as absent', async () => {
    now = new Date(WEEK_LATER.getTime() - 1);
    await expect(service.findOwn(USER)).resolves.toBe(version);
    now = WEEK_LATER;
    await expect(service.find(USER)).resolves.toBeNull();
    await expect(service.findOwn(USER)).resolves.toBeNull();
    await expect(service.restore(USER, true)).rejects.toThrow(
      CvPreviousVersionNotFoundException,
    );
  });

  it('restores the content and removes the added projects without files', async () => {
    await service.restore(USER, false);
    expect(restored).toEqual({
      content: { skills: [] },
      removedProjectIds: [2],
    });
  });

  it('asks before losing changed content', async () => {
    current = { ...current, skills: [] };
    await expect(service.restore(USER, false)).rejects.toThrow(
      CvImportedContentChangedException,
    );
    expect(restored).toBeUndefined();
    await service.restore(USER, true);
    expect(restored).toHaveProperty('content', { skills: [] });
  });

  it('finds nothing to restore without a version', async () => {
    version = null;
    await expect(service.restore(USER, false)).rejects.toThrow(
      CvPreviousVersionNotFoundException,
    );
    await expect(service.find(USER)).resolves.toBeNull();
  });
});
