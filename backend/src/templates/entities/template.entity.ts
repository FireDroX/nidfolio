import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('templates')
export class Template {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ type: 'varchar', length: 40, unique: true })
  slug: string;

  @Column({ type: 'varchar', length: 60 })
  name: string;

  @Column({ name: 'preview_key', type: 'varchar', length: 255, nullable: true })
  previewKey: string | null;

  @Column({ name: 'min_plan', type: 'varchar', length: 16, default: 'free' })
  minPlan: string;

  @Column({ type: 'boolean', default: true })
  available: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt: Date;
}
