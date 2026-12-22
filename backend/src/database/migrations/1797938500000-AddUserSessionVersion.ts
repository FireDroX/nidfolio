import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserSessionVersion1797938500000 implements MigrationInterface {
  name = 'AddUserSessionVersion1797938500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`ALTER TABLE users ADD COLUMN session_version INT UNSIGNED NOT NULL DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`ALTER TABLE users DROP COLUMN session_version`,
    );
  }
}
