import { MigrationInterface, QueryRunner } from 'typeorm';

export class ChangePlanLimits1798116300000 implements MigrationInterface {
  name = 'ChangePlanLimits1798116300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`UPDATE plans SET max_bundle_bytes = 52428800 WHERE code = 'free'`,
    );
    await queryRunner.query(
      String.raw`UPDATE plans SET max_bundle_bytes = 262144000, max_storage_bytes = 524288000 WHERE code = 'pro'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`UPDATE plans SET max_bundle_bytes = 104857600, max_storage_bytes = 2147483648 WHERE code = 'pro'`,
    );
    await queryRunner.query(
      String.raw`UPDATE plans SET max_bundle_bytes = 26214400 WHERE code = 'free'`,
    );
  }
}
