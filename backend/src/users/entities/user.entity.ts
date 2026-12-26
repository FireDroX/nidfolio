import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

export type UserRole = 'user' | 'admin';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ type: 'varchar', length: 254, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 16, default: 'free' })
  plan: string;

  @Column({ type: 'enum', enum: ['user', 'admin'], default: 'user' })
  role: UserRole;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt: Date;

  @Column({
    name: 'session_version',
    type: 'int',
    unsigned: true,
    default: 0,
  })
  sessionVersion: number;

  @Column({ name: 'terms_accepted_at', type: 'datetime', nullable: true })
  termsAcceptedAt: Date | null;
}
