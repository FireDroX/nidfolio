import type { CvProposal } from '../cv-proposal.interface.js';

export class CvImportAvailabilityResponseDto {
  available: boolean;
  model: string | null;
}

export class CvImportProposalResponseDto {
  proposal: CvProposal;
  expiresAt: Date;
}

export class CvVersionResponseDto {
  appliedAt: Date;
  expiresAt: Date;
  modified: boolean;
}

export class CvPreviousVersionResponseDto {
  previousVersion: CvVersionResponseDto | null;
}
