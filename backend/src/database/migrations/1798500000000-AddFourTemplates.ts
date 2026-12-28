import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFourTemplates1798500000000 implements MigrationInterface {
  name = 'AddFourTemplates1798500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`INSERT INTO templates (slug, name) VALUES ('neon', 'Néon'), ('commit', 'Commit'), ('nuage', 'Nuage'), ('bureau', 'Bureau')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`UPDATE portfolios SET template_id = (SELECT id FROM templates WHERE slug = 'minimal'), updated_at = updated_at WHERE template_id IN (SELECT id FROM templates WHERE slug IN ('neon', 'commit', 'nuage', 'bureau'))`,
    );
    await queryRunner.query(
      String.raw`DELETE FROM templates WHERE slug IN ('neon', 'commit', 'nuage', 'bureau')`,
    );
  }
}
