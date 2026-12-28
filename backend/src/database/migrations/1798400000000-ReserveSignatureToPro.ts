import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReserveSignatureToPro1798400000000 implements MigrationInterface {
  name = 'ReserveSignatureToPro1798400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`UPDATE templates SET min_plan = 'pro' WHERE slug = 'signature'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`UPDATE templates SET min_plan = 'free' WHERE slug = 'signature'`,
    );
  }
}
