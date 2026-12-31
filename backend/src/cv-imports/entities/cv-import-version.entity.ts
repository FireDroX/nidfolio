import { Column, Entity, PrimaryColumn } from 'typeorm';
import type {
  CvVersionContent,
  CvVersionHashes,
} from '../cv-import-version.interface.js';

@Entity('cv_import_versions')
export class CvImportVersion {
  @PrimaryColumn({ name: 'user_id', type: 'int', unsigned: true })
  userId: number;

  @Column({ name: 'applied_at', type: 'datetime' })
  appliedAt: Date;

  @Column({ name: 'expires_at', type: 'datetime' })
  expiresAt: Date;

  @Column({ type: 'json' })
  content: CvVersionContent;

  @Column({ type: 'json' })
  applied: CvVersionHashes;
}
