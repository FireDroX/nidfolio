import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddReporterEmail1798211100000 implements MigrationInterface {
  name = 'AddReporterEmail1798211100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`ALTER TABLE reports ADD COLUMN reporter_email VARCHAR(254) NULL DEFAULT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`ALTER TABLE reports DROP COLUMN reporter_email`,
    );
  }
}
