import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import { Project } from '../../projects/entities/project.entity.js';

export const REPORT_REASONS = [
  'phishing',
  'malware',
  'impersonation',
  'illegal',
  'other',
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReportStatus = 'open' | 'actioned' | 'dismissed';

@Entity('reports')
export class Report {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'portfolio_id', type: 'int', unsigned: true, nullable: true })
  portfolioId: number | null;

  @ManyToOne(() => Portfolio, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'portfolio_id' })
  portfolio: Portfolio | null;

  @Column({ name: 'project_id', type: 'int', unsigned: true, nullable: true })
  projectId: number | null;

  @ManyToOne(() => Project, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'project_id' })
  project: Project | null;

  @Column({ name: 'portfolio_username', type: 'varchar', length: 30 })
  portfolioUsername: string;

  @Column({
    name: 'project_slug',
    type: 'varchar',
    length: 60,
    nullable: true,
  })
  projectSlug: string | null;

  @Column({
    name: 'project_title',
    type: 'varchar',
    length: 120,
    nullable: true,
  })
  projectTitle: string | null;

  @Column({
    type: 'enum',
    enum: [...REPORT_REASONS],
  })
  reason: ReportReason;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  message: string | null;

  @Column({
    name: 'reporter_email',
    type: 'varchar',
    length: 254,
    nullable: true,
  })
  reporterEmail: string | null;

  @Column({
    type: 'enum',
    enum: ['open', 'actioned', 'dismissed'],
    default: 'open',
  })
  status: ReportStatus;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt: Date;

  @Column({ name: 'resolved_at', type: 'datetime', nullable: true })
  resolvedAt: Date | null;
}
