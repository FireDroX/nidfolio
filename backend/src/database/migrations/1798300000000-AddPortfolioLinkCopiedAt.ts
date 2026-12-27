import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPortfolioLinkCopiedAt1798300000000 implements MigrationInterface {
  name = 'AddPortfolioLinkCopiedAt1798300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`ALTER TABLE portfolios ADD COLUMN link_copied_at DATETIME NULL DEFAULT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`ALTER TABLE portfolios DROP COLUMN link_copied_at`,
    );
  }
}
