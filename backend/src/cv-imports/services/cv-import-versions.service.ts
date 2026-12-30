import { Inject, Injectable } from '@nestjs/common';
import { CvImportedContentChangedException } from '../../common/exceptions/cv-imports/cv-imported-content-changed.exception.js';
import { CvPreviousVersionNotFoundException } from '../../common/exceptions/cv-imports/cv-previous-version-not-found.exception.js';
import { CvProposalNotFoundException } from '../../common/exceptions/cv-imports/cv-proposal-not-found.exception.js';
import { NothingToImportException } from '../../common/exceptions/cv-imports/nothing-to-import.exception.js';
import { planImport, planRestore } from '../cv-import-changes.js';
import {
  describeImport,
  isModified,
  removableProjects,
} from '../cv-import-version.js';
import { PREVIOUS_VERSION_LIFETIME_MS } from '../cv-imports.constants.js';
import type { CvProposal } from '../cv-proposal.interface.js';
import type { ApplyCvImportDto } from '../dto/apply-cv-import.dto.js';
import type { CvVersionResponseDto } from '../dto/cv-import-response.dto.js';
import type { CvImportVersion } from '../entities/cv-import-version.entity.js';
import type { CvImport } from '../entities/cv-import.entity.js';
import type { CvImportVersionRepository } from '../persistence/cv-import-version.repository.js';
import { wholeSecond } from '../whole-second.js';

@Injectable()
export class CvImportVersionsService {
  constructor(
    @Inject('CvImportVersionsRepository')
    private readonly versions: CvImportVersionRepository,
    @Inject('CvImportsClock') private readonly now: () => Date,
  ) {}

  async apply(
    userId: number,
    choices: ApplyCvImportDto,
  ): Promise<CvVersionResponseDto> {
    const { replace, links, projects } = choices;
    if (!replace?.length && !links?.length && !projects?.length) {
      throw new NothingToImportException();
    }
    const { appliedAt, expiresAt } = await this.versions.apply(
      userId,
      ({ stored, state, plan }) => {
        const proposal = this.readProposal(stored, choices.proposalExpiresAt);
        const changes = planImport(proposal, state, plan, choices);
        const appliedAt = wholeSecond(this.now().getTime());
        return {
          changes,
          describe: (written) => ({
            appliedAt,
            expiresAt: new Date(
              appliedAt.getTime() + PREVIOUS_VERSION_LIFETIME_MS,
            ),
            ...describeImport(state, written, changes),
          }),
        };
      },
    );
    return { appliedAt, expiresAt, modified: false };
  }

  async find(userId: number): Promise<CvVersionResponseDto | null> {
    const { version, state } = await this.versions.find(userId);
    const live = this.live(version);
    return (
      live && {
        appliedAt: live.appliedAt,
        expiresAt: live.expiresAt,
        modified: isModified(live.applied, state),
      }
    );
  }

  async findOwn(userId: number): Promise<CvImportVersion | null> {
    return this.live(await this.versions.findVersion(userId));
  }

  restore(userId: number, discardChanges: boolean): Promise<void> {
    return this.versions.restore(userId, ({ version, state }) => {
      const live = this.live(version);
      if (!live) {
        throw new CvPreviousVersionNotFoundException();
      }
      if (!discardChanges && isModified(live.applied, state)) {
        throw new CvImportedContentChangedException();
      }
      return {
        content: planRestore(live.content, state.portfolio.defaultLocale),
        removedProjectIds: removableProjects(live.applied, state.projects).map(
          ({ id }) => id,
        ),
      };
    });
  }

  private readProposal(stored: CvImport | null, expiresAt: string): CvProposal {
    if (
      !stored?.proposal ||
      !stored.expiresAt ||
      stored.expiresAt <= this.now() ||
      stored.expiresAt.toISOString() !== expiresAt
    ) {
      throw new CvProposalNotFoundException();
    }
    return stored.proposal;
  }

  private live(version: CvImportVersion | null): CvImportVersion | null {
    return version && version.expiresAt > this.now() ? version : null;
  }
}
