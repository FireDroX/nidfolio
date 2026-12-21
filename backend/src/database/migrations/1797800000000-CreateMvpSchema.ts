import { MigrationInterface, QueryRunner } from 'typeorm';

const STATEMENTS = [
  String.raw`CREATE TABLE plans (
    code               VARCHAR(16)     NOT NULL PRIMARY KEY,
    max_projects       INT UNSIGNED    NULL,
    max_bundle_bytes   BIGINT UNSIGNED NOT NULL,
    max_storage_bytes  BIGINT UNSIGNED NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  String.raw`CREATE TABLE users (
    id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    email       VARCHAR(254) NOT NULL UNIQUE,
    plan        VARCHAR(16)  NOT NULL DEFAULT 'free',
    role        ENUM('user', 'admin') NOT NULL DEFAULT 'user',
    created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_users_plan FOREIGN KEY (plan) REFERENCES plans (code)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  String.raw`CREATE TABLE oauth_accounts (
    provider          VARCHAR(16)  NOT NULL,
    provider_user_id  VARCHAR(64)  NOT NULL,
    user_id           INT UNSIGNED NOT NULL,
    login             VARCHAR(64)  NOT NULL,
    PRIMARY KEY (provider, provider_user_id),
    UNIQUE KEY uq_oauth_user_provider (user_id, provider),
    CONSTRAINT fk_oauth_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  String.raw`CREATE TABLE templates (
    id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    slug         VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    name         VARCHAR(60)  NOT NULL,
    preview_key  VARCHAR(255) NULL,
    min_plan     VARCHAR(16)  NOT NULL DEFAULT 'free',
    available    BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_templates_plan FOREIGN KEY (min_plan) REFERENCES plans (code),
    CONSTRAINT ck_templates_slug CHECK (slug REGEXP '^[a-z0-9]([a-z0-9-]*[a-z0-9])?\\z')
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  String.raw`CREATE TABLE portfolios (
    id                    INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id               INT UNSIGNED NOT NULL UNIQUE,
    username              VARCHAR(30) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    status                ENUM('draft', 'published', 'suspended') NOT NULL DEFAULT 'draft',
    display_name          VARCHAR(80)  NOT NULL,
    headline              JSON         NOT NULL,
    bio                   JSON         NULL,
    about                 JSON         NULL,
    avatar_key            VARCHAR(255) NULL,
    location              VARCHAR(80)  NULL,
    contact_email         VARCHAR(254) NULL,
    default_locale        ENUM('fr', 'en') NOT NULL DEFAULT 'fr',
    looking_for           ENUM('internship', 'apprenticeship', 'job', 'freelance') NULL,
    available_from        DATE             NULL,
    duration_months       TINYINT UNSIGNED NULL,
    template_id           INT UNSIGNED NOT NULL,
    config                JSON         NOT NULL DEFAULT '{"version": 1}',
    created_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_portfolios_user     FOREIGN KEY (user_id)     REFERENCES users (id)     ON DELETE CASCADE,
    CONSTRAINT fk_portfolios_template FOREIGN KEY (template_id) REFERENCES templates (id),
    CONSTRAINT ck_portfolios_username CHECK (username REGEXP '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]\\z'),
    CONSTRAINT ck_portfolios_config_size CHECK (CHAR_LENGTH(config) <= 4000)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  String.raw`CREATE TABLE links (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    portfolio_id  INT UNSIGNED NOT NULL,
    kind          ENUM('github', 'linkedin', 'website', 'other') NOT NULL,
    label         VARCHAR(60)  NOT NULL,
    url           VARCHAR(500) NOT NULL,
    position      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    KEY ix_links_portfolio (portfolio_id, position),
    CONSTRAINT fk_links_portfolio FOREIGN KEY (portfolio_id) REFERENCES portfolios (id) ON DELETE CASCADE,
    CONSTRAINT ck_links_https CHECK (url LIKE 'https://%')  -- bloque javascript:
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  String.raw`CREATE TABLE path_steps (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    portfolio_id  INT UNSIGNED NOT NULL,
    kind          ENUM('education', 'experience', 'next') NOT NULL,
    title         JSON         NOT NULL,
    place         VARCHAR(120) NOT NULL,
    started_on    DATE         NULL,
    ended_on      DATE         NULL,
    description   JSON         NULL,
    stack         JSON         NOT NULL DEFAULT '[]',
    position      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    KEY ix_path_portfolio (portfolio_id, position),
    CONSTRAINT fk_path_portfolio FOREIGN KEY (portfolio_id) REFERENCES portfolios (id) ON DELETE CASCADE,
    CONSTRAINT ck_path_dates CHECK (ended_on IS NULL OR started_on IS NULL OR ended_on >= started_on)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  String.raw`CREATE TABLE skills (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    portfolio_id  INT UNSIGNED NOT NULL,
    category      VARCHAR(40)  NOT NULL,
    name          VARCHAR(30)  NOT NULL,
    position      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    UNIQUE KEY uq_skills_name (portfolio_id, category, name),
    CONSTRAINT fk_skills_portfolio FOREIGN KEY (portfolio_id) REFERENCES portfolios (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  String.raw`CREATE TABLE projects (
    id              INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    public_id       CHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    portfolio_id    INT UNSIGNED NOT NULL,
    slug            VARCHAR(60) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    source          ENUM('static', 'github', 'link') NOT NULL,
    name            VARCHAR(120) NOT NULL,
    description     JSON         NOT NULL,
    type            ENUM('game', 'webapp', 'tool') NULL,
    stack           JSON         NOT NULL DEFAULT '[]',
    contributors    JSON         NOT NULL DEFAULT '[]',
    image_key       VARCHAR(255) NULL,
    repo_url        VARCHAR(500) NULL,
    demo_url        VARCHAR(500) NULL,
    github_repo_id  BIGINT UNSIGNED NULL,
    bundle_key      VARCHAR(255)    NULL,
    bundle_bytes    BIGINT UNSIGNED NOT NULL DEFAULT 0,
    published       BOOLEAN  NOT NULL DEFAULT TRUE,
    featured        BOOLEAN  NOT NULL DEFAULT FALSE,
    position        SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_projects_slug (portfolio_id, slug),
    UNIQUE KEY uq_projects_repo (portfolio_id, github_repo_id),
    KEY ix_projects_list (portfolio_id, published, position),
    CONSTRAINT fk_projects_portfolio FOREIGN KEY (portfolio_id) REFERENCES portfolios (id) ON DELETE CASCADE,
    CONSTRAINT ck_projects_public_id CHECK (public_id REGEXP '^[a-z0-9]{16}\\z'),
    CONSTRAINT ck_projects_slug      CHECK (slug REGEXP '^[a-z0-9]([a-z0-9-]*[a-z0-9])?\\z'),
    CONSTRAINT ck_projects_repo_url  CHECK (repo_url IS NULL OR repo_url LIKE 'https://%'),
    CONSTRAINT ck_projects_demo_url  CHECK (demo_url IS NULL OR demo_url LIKE 'https://%'),
    CONSTRAINT ck_projects_source    CHECK (
         (source = 'static' AND bundle_key IS NOT NULL)
      OR (source = 'github' AND github_repo_id IS NOT NULL AND repo_url IS NOT NULL)
      OR (source = 'link'   AND demo_url IS NOT NULL)
    )
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  String.raw`CREATE TABLE daily_views (
    portfolio_id  INT UNSIGNED NOT NULL,
    day           DATE         NOT NULL,
    views         INT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (portfolio_id, day),
    CONSTRAINT fk_views_portfolio FOREIGN KEY (portfolio_id) REFERENCES portfolios (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  String.raw`CREATE TABLE reports (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    portfolio_id  INT UNSIGNED NOT NULL,
    project_id    INT UNSIGNED NULL,
    reason        ENUM('phishing', 'malware', 'impersonation', 'illegal', 'other') NOT NULL,
    message       VARCHAR(1000) NULL,
    status        ENUM('open', 'actioned', 'dismissed') NOT NULL DEFAULT 'open',
    created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY ix_reports_status (status, created_at),
    CONSTRAINT fk_reports_portfolio FOREIGN KEY (portfolio_id) REFERENCES portfolios (id) ON DELETE CASCADE,
    CONSTRAINT fk_reports_project   FOREIGN KEY (project_id)   REFERENCES projects (id)   ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  String.raw`INSERT INTO plans (code, max_projects, max_bundle_bytes, max_storage_bytes) VALUES
    ('free', 5,    26214400,  104857600),   --  25 Mo par projet, 100 Mo au total
    ('pro',  NULL, 104857600, 2147483648)`,
  String.raw`-- 100 Mo par projet, 2 Go au total
  INSERT INTO templates (slug, name) VALUES
    ('signature', 'Signature'),  -- ton portfolio actuel
    ('minimal',   'Minimal')`,
];

const TABLES = [
  'reports',
  'daily_views',
  'projects',
  'skills',
  'path_steps',
  'links',
  'portfolios',
  'templates',
  'oauth_accounts',
  'users',
  'plans',
];

export class CreateMvpSchema1797800000000 implements MigrationInterface {
  name = 'CreateMvpSchema1797800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const statement of STATEMENTS) {
      await queryRunner.query(statement);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of TABLES) {
      await queryRunner.query(`DROP TABLE \`${table}\``);
    }
  }
}
