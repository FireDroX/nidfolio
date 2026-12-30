import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { CvProposal } from '../cv-proposal.interface.js';

@Entity('cv_imports')
export class CvImport {
  @PrimaryColumn({ name: 'user_id', type: 'int', unsigned: true })
  userId: number;

  @Column({ name: 'last_call_at', type: 'datetime' })
  lastCallAt: Date;

  @Column({ type: 'json', nullable: true })
  proposal: CvProposal | null;

  @Column({ name: 'expires_at', type: 'datetime', nullable: true })
  expiresAt: Date | null;
}
