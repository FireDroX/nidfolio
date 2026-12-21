import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type LinkKind = 'github' | 'linkedin' | 'website' | 'other';

@Entity('links')
export class Link {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'portfolio_id', type: 'int', unsigned: true })
  portfolioId: number;

  @Column({ type: 'enum', enum: ['github', 'linkedin', 'website', 'other'] })
  kind: LinkKind;

  @Column({ type: 'varchar', length: 60 })
  label: string;

  @Column({ type: 'varchar', length: 500 })
  url: string;

  @Column({ type: 'smallint', unsigned: true, default: 0 })
  position: number;
}
