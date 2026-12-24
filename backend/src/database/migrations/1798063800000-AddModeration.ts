import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddModeration1798063800000 implements MigrationInterface {
  name = 'AddModeration1798063800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`ALTER TABLE portfolios ADD COLUMN suspension_reason VARCHAR(500) NULL DEFAULT NULL`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE reports ADD COLUMN resolved_at DATETIME NULL DEFAULT NULL`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE reports ADD COLUMN portfolio_username VARCHAR(30) CHARACTER SET ascii COLLATE ascii_bin NULL`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE reports ADD COLUMN project_slug VARCHAR(60) CHARACTER SET ascii COLLATE ascii_bin NULL`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE reports ADD COLUMN project_title VARCHAR(120) NULL`,
    );
    await queryRunner.query(
      String.raw`UPDATE reports JOIN portfolios ON portfolios.id = reports.portfolio_id
        SET reports.portfolio_username = portfolios.username`,
    );
    await queryRunner.query(
      String.raw`UPDATE reports JOIN projects ON projects.id = reports.project_id
        SET reports.project_slug = projects.slug, reports.project_title = projects.name`,
    );
    await queryRunner.query(
      String.raw`UPDATE reports SET resolved_at = CURRENT_TIMESTAMP WHERE status <> 'open'`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE reports MODIFY COLUMN portfolio_username VARCHAR(30) CHARACTER SET ascii COLLATE ascii_bin NOT NULL`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE reports DROP FOREIGN KEY fk_reports_portfolio`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE reports MODIFY COLUMN portfolio_id INT UNSIGNED NULL`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE reports ADD CONSTRAINT fk_reports_portfolio FOREIGN KEY (portfolio_id) REFERENCES portfolios (id) ON DELETE SET NULL`,
    );
    await queryRunner.query(
      String.raw`CREATE INDEX ix_reports_resolved ON reports (resolved_at)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`DROP INDEX ix_reports_resolved ON reports`,
    );
    await queryRunner.query(
      String.raw`DELETE FROM reports WHERE portfolio_id IS NULL`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE reports DROP FOREIGN KEY fk_reports_portfolio`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE reports MODIFY COLUMN portfolio_id INT UNSIGNED NOT NULL`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE reports ADD CONSTRAINT fk_reports_portfolio FOREIGN KEY (portfolio_id) REFERENCES portfolios (id) ON DELETE CASCADE`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE reports DROP COLUMN project_title`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE reports DROP COLUMN project_slug`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE reports DROP COLUMN portfolio_username`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE reports DROP COLUMN resolved_at`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE portfolios DROP COLUMN suspension_reason`,
    );
  }
}
