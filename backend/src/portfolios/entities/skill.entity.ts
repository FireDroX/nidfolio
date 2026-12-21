import { Column, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';

@Entity('skills')
@Unique('uq_skills_name', ['portfolioId', 'category', 'name'])
export class Skill {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'portfolio_id', type: 'int', unsigned: true })
  portfolioId: number;

  @Column({ type: 'varchar', length: 40 })
  category: string;

  @Column({ type: 'varchar', length: 30 })
  name: string;

  @Column({ type: 'smallint', unsigned: true, default: 0 })
  position: number;
}
