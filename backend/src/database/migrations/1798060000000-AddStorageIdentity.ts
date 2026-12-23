import { randomBytes } from 'node:crypto';
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStorageIdentity1798060000000 implements MigrationInterface {
  name = 'AddStorageIdentity1798060000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`CREATE TABLE storage_identity (
        id        TINYINT UNSIGNED NOT NULL PRIMARY KEY,
        identity  CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    );
    await queryRunner.query(
      String.raw`INSERT INTO storage_identity (id, identity) VALUES (1, ?)`,
      [randomBytes(32).toString('hex')],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(String.raw`DROP TABLE storage_identity`);
  }
}
