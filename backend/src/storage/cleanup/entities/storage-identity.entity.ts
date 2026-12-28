import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('storage_identity')
export class StorageIdentity {
  @PrimaryColumn({ type: 'tinyint', unsigned: true })
  id: number;

  @Column({ type: 'char', length: 64 })
  identity: string;
}
