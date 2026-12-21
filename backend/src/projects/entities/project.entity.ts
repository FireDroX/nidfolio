import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import type { LocalizedText } from '../../portfolios/entities/localized-text.js';
import { Portfolio } from '../../portfolios/entities/portfolio.entity.js';

export type ProjectSource = 'static' | 'github' | 'link';
export type ProjectType = 'game' | 'webapp' | 'tool';

@Entity('projects')
@Unique('uq_projects_slug', ['portfolioId', 'slug'])
@Unique('uq_projects_repo', ['portfolioId', 'githubRepoId'])
export class Project {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'public_id', type: 'char', length: 16, unique: true })
  publicId: string;

  @Column({ name: 'portfolio_id', type: 'int', unsigned: true })
  portfolioId: number;

  @ManyToOne(() => Portfolio, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'portfolio_id' })
  portfolio: Portfolio;

  @Column({ type: 'varchar', length: 60 })
  slug: string;

  @Column({ type: 'enum', enum: ['static', 'github', 'link'] })
  source: ProjectSource;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'json' })
  description: LocalizedText;

  @Column({ type: 'enum', enum: ['game', 'webapp', 'tool'], nullable: true })
  type: ProjectType | null;

  @Column({ type: 'json' })
  stack: string[];

  @Column({ type: 'json' })
  contributors: string[];

  @Column({ name: 'image_key', type: 'varchar', length: 255, nullable: true })
  imageKey: string | null;

  @Column({ name: 'repo_url', type: 'varchar', length: 500, nullable: true })
  repoUrl: string | null;

  @Column({ name: 'demo_url', type: 'varchar', length: 500, nullable: true })
  demoUrl: string | null;

  @Column({
    name: 'github_repo_id',
    type: 'bigint',
    unsigned: true,
    nullable: true,
  })
  githubRepoId: string | null;

  @Column({ name: 'bundle_key', type: 'varchar', length: 255, nullable: true })
  bundleKey: string | null;

  @Column({
    name: 'bundle_bytes',
    type: 'bigint',
    unsigned: true,
    default: 0,
  })
  bundleBytes: string;

  @Column({ type: 'boolean', default: true })
  published: boolean;

  @Column({ type: 'boolean', default: false })
  featured: boolean;

  @Column({ type: 'smallint', unsigned: true, default: 0 })
  position: number;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  updatedAt: Date;
}
