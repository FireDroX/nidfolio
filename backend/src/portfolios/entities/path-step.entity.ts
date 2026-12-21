import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { LocalizedText } from './localized-text.js';

export type PathStepKind = 'education' | 'experience' | 'next';

@Entity('path_steps')
export class PathStep {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'portfolio_id', type: 'int', unsigned: true })
  portfolioId: number;

  @Column({ type: 'enum', enum: ['education', 'experience', 'next'] })
  kind: PathStepKind;

  @Column({ type: 'json' })
  title: LocalizedText;

  @Column({ type: 'varchar', length: 120 })
  place: string;

  @Column({ name: 'started_on', type: 'date', nullable: true })
  startedOn: string | null;

  @Column({ name: 'ended_on', type: 'date', nullable: true })
  endedOn: string | null;

  @Column({ type: 'json', nullable: true })
  description: LocalizedText | null;

  @Column({ type: 'json' })
  stack: string[];

  @Column({ type: 'smallint', unsigned: true, default: 0 })
  position: number;
}
