import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

export type ReportReason =
  'phishing' | 'malware' | 'impersonation' | 'illegal' | 'other';
export type ReportStatus = 'open' | 'actioned' | 'dismissed';

@Entity('reports')
export class Report {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'portfolio_id', type: 'int', unsigned: true })
  portfolioId: number;

  @Column({ name: 'project_id', type: 'int', unsigned: true, nullable: true })
  projectId: number | null;

  @Column({
    type: 'enum',
    enum: ['phishing', 'malware', 'impersonation', 'illegal', 'other'],
  })
  reason: ReportReason;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  message: string | null;

  @Column({
    type: 'enum',
    enum: ['open', 'actioned', 'dismissed'],
    default: 'open',
  })
  status: ReportStatus;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt: Date;
}
