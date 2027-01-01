import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPortfolioCvSettings1799000000000 implements MigrationInterface {
  name = 'AddPortfolioCvSettings1799000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`ALTER TABLE portfolios ADD COLUMN cv_settings JSON NULL DEFAULT NULL AFTER config`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`ALTER TABLE portfolios DROP COLUMN cv_settings`,
    );
  }
}
