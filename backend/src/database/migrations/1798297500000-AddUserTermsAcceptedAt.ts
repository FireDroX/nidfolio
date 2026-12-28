import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserTermsAcceptedAt1798297500000 implements MigrationInterface {
  name = 'AddUserTermsAcceptedAt1798297500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`ALTER TABLE users ADD COLUMN terms_accepted_at DATETIME NULL DEFAULT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`ALTER TABLE users DROP COLUMN terms_accepted_at`,
    );
  }
}
