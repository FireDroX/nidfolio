import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPortfolioFirstPublishedAt1798063700000 implements MigrationInterface {
  name = 'AddPortfolioFirstPublishedAt1798063700000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`ALTER TABLE portfolios ADD COLUMN first_published_at DATETIME NULL DEFAULT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`ALTER TABLE portfolios DROP COLUMN first_published_at`,
    );
  }
}
