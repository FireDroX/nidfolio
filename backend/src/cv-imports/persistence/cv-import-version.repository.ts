import type { Plan } from '../../plans/entities/plan.entity.js';
import type {
  CvImportChanges,
  CvPortfolioState,
  CvVersionContent,
} from '../cv-import-version.interface.js';
import type { CvImportVersion } from '../entities/cv-import-version.entity.js';
import type { CvImport } from '../entities/cv-import.entity.js';

export type NewCvImportVersion = Omit<CvImportVersion, 'userId'>;

export interface CvImportTarget {
  stored: CvImport | null;
  state: CvPortfolioState;
  plan: Plan;
}

export interface PreparedImport {
  changes: CvImportChanges;
  describe: (written: CvPortfolioState) => NewCvImportVersion;
}

export interface CvVersionTarget {
  version: CvImportVersion | null;
  state: CvPortfolioState;
}

export interface PreparedRestore {
  content: CvVersionContent;
  removedProjectIds: number[];
}

export interface CvImportVersionRepository {
  apply(
    userId: number,
    prepare: (target: CvImportTarget) => PreparedImport,
  ): Promise<NewCvImportVersion>;
  find(userId: number): Promise<CvVersionTarget>;
  findVersion(userId: number): Promise<CvImportVersion | null>;
  restore(
    userId: number,
    prepare: (target: CvVersionTarget) => PreparedRestore,
  ): Promise<void>;
  deleteExpired(now: Date): Promise<number>;
}
