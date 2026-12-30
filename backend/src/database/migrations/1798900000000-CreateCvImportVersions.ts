import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCvImportVersions1798900000000 implements MigrationInterface {
  name = 'CreateCvImportVersions1798900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`CREATE TABLE cv_import_versions (
        user_id     INT UNSIGNED  NOT NULL PRIMARY KEY,
        applied_at  DATETIME      NOT NULL,
        expires_at  DATETIME      NOT NULL,
        content     JSON          NOT NULL,
        applied     JSON          NOT NULL,
        KEY ix_cv_import_versions_purge (expires_at),
        CONSTRAINT fk_cv_import_versions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(String.raw`DROP TABLE cv_import_versions`);
  }
}
