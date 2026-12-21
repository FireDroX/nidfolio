import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('plans')
export class Plan {
  @PrimaryColumn({ type: 'varchar', length: 16 })
  code: string;

  @Column({ name: 'max_projects', type: 'int', unsigned: true, nullable: true })
  maxProjects: number | null;

  @Column({ name: 'max_bundle_bytes', type: 'bigint', unsigned: true })
  maxBundleBytes: string;

  @Column({ name: 'max_storage_bytes', type: 'bigint', unsigned: true })
  maxStorageBytes: string;
}
