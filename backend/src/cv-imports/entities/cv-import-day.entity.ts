import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('cv_import_days')
export class CvImportDay {
  @PrimaryColumn({ type: 'date' })
  day: string;

  @Column({ type: 'int', unsigned: true, default: 0 })
  calls: number;

  @Column({ type: 'double', default: 0 })
  neurons: number;
}
