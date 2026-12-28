-- 004 : achievements personnalisés (offre Pro), indépendant de 002 et 003

ALTER TABLE plans
  ADD COLUMN max_custom_achievements INT UNSIGNED NOT NULL DEFAULT 0;
UPDATE plans SET max_custom_achievements = 20 WHERE code = 'pro';

-- Garantit qu'un achievement ne vise qu'un projet du même portfolio.
ALTER TABLE projects
  ADD UNIQUE KEY uq_projects_owner (portfolio_id, id);

CREATE TABLE custom_achievements (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  portfolio_id   INT UNSIGNED NOT NULL,
  emoji          VARCHAR(16)  NOT NULL,
  name           JSON         NOT NULL,
  description    JSON         NOT NULL,
  hint           JSON         NULL,
  trigger_type   ENUM('secret_word', 'page_visited', 'project_opened', 'project_event',
                      'projects_viewed', 'visit_days', 'time_spent', 'utm_source') NOT NULL,
  trigger_value  VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NULL,
  project_id     INT UNSIGNED NULL,
  position       SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_custom_achievements_list (portfolio_id, position),
  CONSTRAINT fk_custom_achievements_portfolio FOREIGN KEY (portfolio_id)
    REFERENCES portfolios (id) ON DELETE CASCADE,
  CONSTRAINT fk_custom_achievements_project FOREIGN KEY (portfolio_id, project_id)
    REFERENCES projects (portfolio_id, id) ON DELETE CASCADE,
  CONSTRAINT ck_custom_achievements_trigger CHECK (CASE trigger_type
    WHEN 'project_opened' THEN project_id IS NOT NULL AND trigger_value IS NULL
    WHEN 'project_event'  THEN project_id IS NOT NULL AND trigger_value IS NOT NULL
                               AND trigger_value REGEXP '^[a-z0-9][a-z0-9-]{0,39}\\z'
    WHEN 'page_visited'   THEN project_id IS NULL AND trigger_value IS NOT NULL
                               AND trigger_value IN ('about', 'projects', 'contact')
    WHEN 'secret_word'    THEN project_id IS NULL AND trigger_value IS NOT NULL
                               AND trigger_value REGEXP '^[a-z0-9]{3,30}\\z'
    WHEN 'utm_source'     THEN project_id IS NULL AND trigger_value IS NOT NULL
                               AND trigger_value REGEXP '^[a-z0-9_-]{1,40}\\z'
    ELSE project_id IS NULL AND trigger_value IS NOT NULL
         AND trigger_value REGEXP '^[1-9][0-9]{0,3}\\z'
  END)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
