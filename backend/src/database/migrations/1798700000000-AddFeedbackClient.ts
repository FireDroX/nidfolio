import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFeedbackClient1798700000000 implements MigrationInterface {
  name = 'AddFeedbackClient1798700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`ALTER TABLE feedback_messages ADD COLUMN browser VARCHAR(40) NULL DEFAULT NULL AFTER message`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE feedback_messages ADD COLUMN system VARCHAR(40) NULL DEFAULT NULL AFTER browser`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`ALTER TABLE feedback_messages DROP COLUMN system`,
    );
    await queryRunner.query(
      String.raw`ALTER TABLE feedback_messages DROP COLUMN browser`,
    );
  }
}
