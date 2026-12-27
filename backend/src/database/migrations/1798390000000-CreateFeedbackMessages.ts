import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateFeedbackMessages1798390000000 implements MigrationInterface {
  name = 'CreateFeedbackMessages1798390000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      String.raw`CREATE TABLE feedback_messages (
        id           INT UNSIGNED  NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id      INT UNSIGNED  NOT NULL,
        page         VARCHAR(200)  NOT NULL,
        message      VARCHAR(1000) NOT NULL,
        created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
        resolved_at  DATETIME      NULL DEFAULT NULL,
        KEY ix_feedback_messages_state (resolved_at, created_at),
        CONSTRAINT fk_feedback_messages_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(String.raw`DROP TABLE feedback_messages`);
  }
}
