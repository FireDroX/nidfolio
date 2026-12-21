-- 003 : V3 (modèles de la communauté)

ALTER TABLE templates
  ADD COLUMN author_id INT UNSIGNED NULL AFTER name,  -- NULL = modèle officiel
  ADD CONSTRAINT fk_templates_author FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE SET NULL;

-- Une version envoyée n'est jamais modifiée : l'auteur en crée une nouvelle.
-- Sa mise à jour ne change donc pas le site de ceux qui utilisent l'ancienne.
CREATE TABLE template_versions (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  template_id  INT UNSIGNED NOT NULL,
  version      SMALLINT UNSIGNED NOT NULL,
  files_key    VARCHAR(255) NOT NULL,  -- dossier HTML/CSS dans le S3
  status       ENUM('draft', 'pending', 'approved', 'rejected') NOT NULL DEFAULT 'draft',
  review_note  VARCHAR(500) NULL,      -- motif du refus
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_template_version (template_id, version),
  UNIQUE KEY uq_template_version_ref (template_id, id),  -- pour la clé composée ci-dessous
  KEY ix_versions_review (status, created_at),
  CONSTRAINT fk_versions_template FOREIGN KEY (template_id) REFERENCES templates (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- NULL = modèle officiel, lu dans le dépôt.
-- La clé composée garantit que la version appartient bien au modèle choisi.
ALTER TABLE portfolios
  ADD COLUMN template_version_id INT UNSIGNED NULL AFTER template_id,
  ADD CONSTRAINT fk_portfolios_version FOREIGN KEY (template_id, template_version_id)
    REFERENCES template_versions (template_id, id);
