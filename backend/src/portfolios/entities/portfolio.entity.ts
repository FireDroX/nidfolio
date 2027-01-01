import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Template } from '../../templates/entities/template.entity.js';
import type { CvSettings } from './cv-settings.js';
import type { Locale, LocalizedText } from './localized-text.js';

export type PortfolioStatus = 'draft' | 'published' | 'suspended';
export type LookingFor = 'internship' | 'apprenticeship' | 'job' | 'freelance';

@Entity('portfolios')
export class Portfolio {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'user_id', type: 'int', unsigned: true, unique: true })
  userId: number;

  @Column({ type: 'varchar', length: 30, unique: true })
  username: string;

  @Column({
    type: 'enum',
    enum: ['draft', 'published', 'suspended'],
    default: 'draft',
  })
  status: PortfolioStatus;

  @Column({ name: 'display_name', type: 'varchar', length: 80 })
  displayName: string;

  @Column({ type: 'json' })
  headline: LocalizedText;

  @Column({ type: 'json', nullable: true })
  bio: LocalizedText | null;

  @Column({ type: 'json', nullable: true })
  about: LocalizedText | null;

  @Column({ name: 'avatar_key', type: 'varchar', length: 255, nullable: true })
  avatarKey: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  location: string | null;

  @Column({
    name: 'contact_email',
    type: 'varchar',
    length: 254,
    nullable: true,
  })
  contactEmail: string | null;

  @Column({
    name: 'default_locale',
    type: 'enum',
    enum: ['fr', 'en'],
    default: 'fr',
  })
  defaultLocale: Locale;

  @Column({
    name: 'looking_for',
    type: 'enum',
    enum: ['internship', 'apprenticeship', 'job', 'freelance'],
    nullable: true,
  })
  lookingFor: LookingFor | null;

  @Column({ name: 'available_from', type: 'date', nullable: true })
  availableFrom: string | null;

  @Column({
    name: 'duration_months',
    type: 'tinyint',
    unsigned: true,
    nullable: true,
  })
  durationMonths: number | null;

  @Column({ name: 'template_id', type: 'int', unsigned: true })
  templateId: number;

  @ManyToOne(() => Template)
  @JoinColumn({ name: 'template_id' })
  template: Template;

  @Column({ type: 'json' })
  config: Record<string, unknown>;

  @Column({ name: 'cv_settings', type: 'json', nullable: true, select: false })
  cvSettings?: CvSettings | null;

  @Column({
    name: 'suspension_reason',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  suspensionReason: string | null;

  @Column({ name: 'first_published_at', type: 'datetime', nullable: true })
  firstPublishedAt: Date | null;

  @Column({
    name: 'first_publication_undated',
    type: 'boolean',
    default: false,
  })
  firstPublicationUndated: boolean;

  @Column({ name: 'link_copied_at', type: 'datetime', nullable: true })
  linkCopiedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  updatedAt: Date;
}
