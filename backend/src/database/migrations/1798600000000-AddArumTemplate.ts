import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddArumTemplate1798600000000 implements MigrationInterface {
  name = 'AddArumTemplate1798600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`INSERT INTO templates (slug, name, min_plan) VALUES ('arum', 'Arum', 'pro')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`UPDATE portfolios SET template_id = (SELECT id FROM templates WHERE slug = 'minimal'), updated_at = updated_at WHERE template_id IN (SELECT id FROM templates WHERE slug = 'arum')`,
    );
    await queryRunner.query(
      String.raw`DELETE FROM templates WHERE slug = 'arum'`,
    );
  }
}
