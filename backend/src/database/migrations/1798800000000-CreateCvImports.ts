import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCvImports1798800000000 implements MigrationInterface {
  name = 'CreateCvImports1798800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`CREATE TABLE cv_imports (
        user_id       INT UNSIGNED  NOT NULL PRIMARY KEY,
        last_call_at  DATETIME      NOT NULL,
        proposal      JSON          NULL DEFAULT NULL,
        expires_at    DATETIME      NULL DEFAULT NULL,
        KEY ix_cv_imports_purge (last_call_at, expires_at),
        CONSTRAINT fk_cv_imports_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    );
    await queryRunner.query(
      String.raw`CREATE TABLE cv_import_days (
        day      DATE          NOT NULL PRIMARY KEY,
        calls    INT UNSIGNED  NOT NULL DEFAULT 0,
        neurons  DOUBLE        NOT NULL DEFAULT 0
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(String.raw`DROP TABLE cv_import_days`);
    await queryRunner.query(String.raw`DROP TABLE cv_imports`);
  }
}
