import type { CvProposal } from '../cv-proposal.interface.js';
import type { CvImport } from '../entities/cv-import.entity.js';

export interface CvImportUsage {
  lastCallAt: Date | null;
  callsOfTheDay: number;
}

export interface CvImportCall {
  userId: number;
  day: string;
  calledAt: Date;
}

export interface CvImportRepository {
  find(userId: number): Promise<CvImport | null>;
  findUsage(userId: number, day: string): Promise<CvImportUsage>;
  reserve(
    call: CvImportCall,
    assertAllowed: (usage: CvImportUsage) => void,
  ): Promise<void>;
  addNeurons(day: string, neurons: number): Promise<void>;
  saveProposal(
    userId: number,
    proposal: CvProposal,
    expiresAt: Date,
  ): Promise<void>;
  deleteStale(calledUpTo: Date, now: Date): Promise<number>;
}
