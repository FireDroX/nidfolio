-- 002 : V2 (CV en PDF, suivi des ouvertures, score)

-- CV : généré depuis portfolios, path_steps, skills et projects.
-- Seuls les réglages propres au PDF sont stockés, dans portfolios.cv_settings,
-- que la migration AddPortfolioCvSettings ajoute :
-- {"title": {"fr": "…", "en": "…"}, "phone": "…", "projects": ["<public_id>"]}

-- Suivi : un lien par destinataire, /<pseudo>?l=<code>
CREATE TABLE tracked_links (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  portfolio_id  INT UNSIGNED NOT NULL,
  code          CHAR(8) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  label         VARCHAR(80) NOT NULL,  -- « Entreprise X », visible par le propriétaire seul
  created_at    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at    DATETIME    NULL,
  KEY ix_tracked_portfolio (portfolio_id, created_at),
  CONSTRAINT fk_tracked_portfolio FOREIGN KEY (portfolio_id) REFERENCES portfolios (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Ni IP, ni user-agent, ni cookie. À purger après 12 mois.
-- À enregistrer depuis le navigateur (sendBeacon), pas au chargement côté
-- serveur : sinon les robots d'aperçu (LinkedIn, Discord, antivirus de
-- messagerie) comptent comme des ouvertures.
CREATE TABLE link_opens (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  link_id    INT UNSIGNED NOT NULL,
  opened_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_opens_link (link_id, opened_at),
  KEY ix_opens_purge (opened_at),
  CONSTRAINT fk_opens_link FOREIGN KEY (link_id) REFERENCES tracked_links (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Score : aucune table. Il se calcule à la demande à partir du contenu, donc
-- il est toujours à jour et ses règles changent sans migration.
