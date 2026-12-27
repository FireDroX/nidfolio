-- 001 : MVP (MariaDB 10.6+)
-- Principe : le CONTENU est dans des tables, le même pour tous les modèles.
-- Un MODÈLE est un site complet (/, /about, /projects, /projects/<slug>,
-- /contact) : un dossier HTML/CSS dans le dépôt, templates/<slug>/.
-- portfolios.config ne garde que les réglages de la personne.
-- Les textes traduits sont en JSON : {"fr": "...", "en": "..."}.
-- Toutes les dates sont en UTC.

-- Limites de chaque offre. NULL = illimité. Modifiable sans redéployer.
CREATE TABLE plans (
  code               VARCHAR(16)     NOT NULL PRIMARY KEY,
  max_projects       INT UNSIGNED    NULL,
  max_bundle_bytes   BIGINT UNSIGNED NOT NULL,  -- taille décompressée d'un projet
  max_storage_bytes  BIGINT UNSIGNED NOT NULL   -- total par portfolio
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE users (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email       VARCHAR(254) NOT NULL UNIQUE,
  plan        VARCHAR(16)  NOT NULL DEFAULT 'free',
  role        ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  session_version  INT UNSIGNED NOT NULL DEFAULT 0,  -- augmente à chaque déconnexion
  terms_accepted_at  DATETIME  NULL DEFAULT NULL,    -- âge et conditions, à la création du portfolio
  CONSTRAINT fk_users_plan FOREIGN KEY (plan) REFERENCES plans (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Connexion GitHub. Aucun jeton OAuth n'est conservé : les repos publics
-- se lisent sans lui. Un autre fournisseur s'ajoute sans toucher à users.
CREATE TABLE oauth_accounts (
  provider          VARCHAR(16)  NOT NULL,
  provider_user_id  VARCHAR(64)  NOT NULL,  -- id numérique, stable même si le pseudo change
  user_id           INT UNSIGNED NOT NULL,
  login             VARCHAR(64)  NOT NULL,
  PRIMARY KEY (provider, provider_user_id),
  UNIQUE KEY uq_oauth_user_provider (user_id, provider),
  CONSTRAINT fk_oauth_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Le HTML/CSS et les couleurs par défaut sont dans le dossier du modèle.
CREATE TABLE templates (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug         VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,  -- nom du dossier
  name         VARCHAR(60)  NOT NULL,
  preview_key  VARCHAR(255) NULL,      -- image dans le S3
  min_plan     VARCHAR(16)  NOT NULL DEFAULT 'free',
  -- FALSE = retiré du choix, mais toujours affiché pour ceux qui l'utilisent
  available    BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_templates_plan FOREIGN KEY (min_plan) REFERENCES plans (code),
  CONSTRAINT ck_templates_slug CHECK (slug REGEXP '^[a-z0-9]([a-z0-9-]*[a-z0-9])?\\z')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE portfolios (
  id                    INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id               INT UNSIGNED NOT NULL UNIQUE,  -- un portfolio par compte
  username              VARCHAR(30) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  status                ENUM('draft', 'published', 'suspended') NOT NULL DEFAULT 'draft',

  display_name          VARCHAR(80)  NOT NULL,
  headline              JSON         NOT NULL,
  bio                   JSON         NULL,  -- accroche courte, page d'accueil
  about                 JSON         NULL,  -- texte long, page /about
  avatar_key            VARCHAR(255) NULL,
  location              VARCHAR(80)  NULL,
  contact_email         VARCHAR(254) NULL,  -- public, distinct de users.email
  default_locale        ENUM('fr', 'en') NOT NULL DEFAULT 'fr',

  -- Badge de disponibilité
  looking_for           ENUM('internship', 'apprenticeship', 'job', 'freelance') NULL,
  available_from        DATE             NULL,
  duration_months       TINYINT UNSIGNED NULL,

  -- Changer de modèle = changer template_id. Le contenu ne bouge pas.
  template_id           INT UNSIGNED NOT NULL,
  -- Réglages facultatifs : couleurs, polices, pages masquées.
  -- Voir portfolio-config.schema.json
  config                JSON         NOT NULL DEFAULT '{"version": 1}',

  suspension_reason     VARCHAR(500) NULL,  -- motif donné par un administrateur

  first_published_at    DATETIME     NULL,  -- écrite une seule fois, à la première publication
  first_publication_undated BOOLEAN NOT NULL DEFAULT FALSE,  -- publié sans date : elle reste vide
  link_copied_at        DATETIME     NULL,  -- écrite une seule fois, au premier « Copier mon lien »
  created_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_portfolios_user     FOREIGN KEY (user_id)     REFERENCES users (id)     ON DELETE CASCADE,
  CONSTRAINT fk_portfolios_template FOREIGN KEY (template_id) REFERENCES templates (id),
  -- 3 à 30 caractères, minuscules, chiffres et tirets (jamais au bord).
  -- Les pseudos réservés (admin, api, login...) sont refusés dans le code.
  CONSTRAINT ck_portfolios_username CHECK (username REGEXP '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]\\z'),
  CONSTRAINT ck_portfolios_config_size CHECK (CHAR_LENGTH(config) <= 4000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE links (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  portfolio_id  INT UNSIGNED NOT NULL,
  kind          ENUM('github', 'linkedin', 'website', 'other') NOT NULL,
  label         VARCHAR(60)  NOT NULL,
  url           VARCHAR(500) NOT NULL,
  position      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  KEY ix_links_portfolio (portfolio_id, position),
  CONSTRAINT fk_links_portfolio FOREIGN KEY (portfolio_id) REFERENCES portfolios (id) ON DELETE CASCADE,
  CONSTRAINT ck_links_https CHECK (url LIKE 'https://%')  -- bloque javascript:
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Parcours : formation, expérience, objectif
CREATE TABLE path_steps (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  portfolio_id  INT UNSIGNED NOT NULL,
  kind          ENUM('education', 'experience', 'next') NOT NULL,
  title         JSON         NOT NULL,
  place         VARCHAR(120) NOT NULL,
  started_on    DATE         NULL,
  ended_on      DATE         NULL,  -- NULL = en cours
  description   JSON         NULL,
  stack         JSON         NOT NULL DEFAULT '[]',
  position      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  KEY ix_path_portfolio (portfolio_id, position),
  CONSTRAINT fk_path_portfolio FOREIGN KEY (portfolio_id) REFERENCES portfolios (id) ON DELETE CASCADE,
  CONSTRAINT ck_path_dates CHECK (ended_on IS NULL OR started_on IS NULL OR ended_on >= started_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE skills (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  portfolio_id  INT UNSIGNED NOT NULL,
  category      VARCHAR(40)  NOT NULL,  -- Frontend, Backend, Outils, Langues...
  name          VARCHAR(30)  NOT NULL,  -- même limite que utils/stack.js
  position      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_skills_name (portfolio_id, category, name),
  CONSTRAINT fk_skills_portfolio FOREIGN KEY (portfolio_id) REFERENCES portfolios (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE projects (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  -- Sous-domaine isolé du projet jouable : https://<public_id>.<domaine-projets>
  public_id       CHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  portfolio_id    INT UNSIGNED NOT NULL,
  slug            VARCHAR(60) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  source          ENUM('static', 'github', 'link') NOT NULL,

  name            VARCHAR(120) NOT NULL,
  description     JSON         NOT NULL,
  type            ENUM('game', 'webapp', 'tool') NULL,
  stack           JSON         NOT NULL DEFAULT '[]',
  contributors    JSON         NOT NULL DEFAULT '[]',
  image_key       VARCHAR(255) NULL,  -- dans le S3, plus en base64 dans la base
  repo_url        VARCHAR(500) NULL,
  demo_url        VARCHAR(500) NULL,

  github_repo_id  BIGINT UNSIGNED NULL,

  -- Projet statique : dossier S3 du ZIP extrait. Pour le remplacer, envoyer
  -- les fichiers sous une nouvelle clé, changer bundle_key, effacer l'ancienne.
  bundle_key      VARCHAR(255)    NULL,
  bundle_bytes    BIGINT UNSIGNED NOT NULL DEFAULT 0,

  published       BOOLEAN  NOT NULL DEFAULT TRUE,
  featured        BOOLEAN  NOT NULL DEFAULT FALSE,
  position        SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  UNIQUE KEY uq_projects_slug (portfolio_id, slug),
  UNIQUE KEY uq_projects_repo (portfolio_id, github_repo_id),  -- pas de double import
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Compteur de vues : un total par jour, aucune donnée sur le visiteur.
CREATE TABLE daily_views (
  portfolio_id  INT UNSIGNED NOT NULL,
  day           DATE         NOT NULL,
  views         INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (portfolio_id, day),
  CONSTRAINT fk_views_portfolio FOREIGN KEY (portfolio_id) REFERENCES portfolios (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Bouton « Signaler » : indispensable, puisque le site héberge du code d'inconnus.
CREATE TABLE reports (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  portfolio_id  INT UNSIGNED NULL,  -- NULL : portfolio supprimé, le signalement reste
  project_id    INT UNSIGNED NULL,
  reason        ENUM('phishing', 'malware', 'impersonation', 'illegal', 'other') NOT NULL,
  message       VARCHAR(1000) NULL,
  status        ENUM('open', 'actioned', 'dismissed') NOT NULL DEFAULT 'open',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at   DATETIME NULL,  -- date de traitement ; effacé 30 jours après
  -- Facultatif, pour répondre au signaleur ; jamais montré au propriétaire signalé.
  reporter_email VARCHAR(254) NULL,
  -- Copies prises au signalement : elles survivent à la suppression de la cible.
  portfolio_username VARCHAR(30) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  project_slug       VARCHAR(60) CHARACTER SET ascii COLLATE ascii_bin NULL,
  project_title      VARCHAR(120) NULL,
  KEY ix_reports_status (status, created_at),
  KEY ix_reports_resolved (resolved_at),
  CONSTRAINT fk_reports_portfolio FOREIGN KEY (portfolio_id) REFERENCES portfolios (id) ON DELETE SET NULL,
  CONSTRAINT fk_reports_project   FOREIGN KEY (project_id)   REFERENCES projects (id)   ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Messages de retour d'un compte à l'éditeur. L'état se déduit de resolved_at (NULL : à traiter).
CREATE TABLE feedback_messages (
  id           INT UNSIGNED  NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id      INT UNSIGNED  NOT NULL,
  page         VARCHAR(200)  NOT NULL,  -- chemin du dashboard
  message      VARCHAR(1000) NOT NULL,
  created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at  DATETIME      NULL DEFAULT NULL,
  KEY ix_feedback_messages_state (resolved_at, created_at),
  CONSTRAINT fk_feedback_messages_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Identité de cette base : une seule ligne, tirée au hasard par la migration.
-- La même valeur, écrite dans le bucket, autorise le nettoyage à y supprimer.
CREATE TABLE storage_identity (
  id        TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  identity  CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Données de départ. Les tailles sont des propositions à ajuster.
INSERT INTO plans (code, max_projects, max_bundle_bytes, max_storage_bytes) VALUES
  ('free', 5,    52428800,  104857600),   --  50 Mio par projet, 100 Mio au total
  ('pro',  NULL, 262144000, 524288000);   -- 250 Mio par projet, 500 Mio au total

INSERT INTO templates (slug, name) VALUES
  ('signature', 'Signature'),  -- ton portfolio actuel
  ('minimal',   'Minimal');
