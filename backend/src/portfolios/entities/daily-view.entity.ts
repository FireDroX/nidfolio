import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('daily_views')
export class DailyView {
  @PrimaryColumn({ name: 'portfolio_id', type: 'int', unsigned: true })
  portfolioId: number;

  @PrimaryColumn({ type: 'date' })
  day: string;

  @Column({ type: 'int', unsigned: true, default: 0 })
  views: number;
}
