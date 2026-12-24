# Achievements

Deux niveaux :

- **Bêta** : les achievements intégrés, gratuits, identiques pour tous les portfolios.
- **En v2, pour l'offre Pro** : les achievements personnalisés, documentés ici mais sans aucun code pour l'instant.

## Achievements intégrés

Reprends les noms, emojis, textes et indices d'origine, en français et en anglais. Ils viennent de `FireDroX/dynamic-portfolio` (lecture seule) : `client/src/utils/achievements.json`, `client/src/utils/achievements/`, `client/src/pages/Achievements.jsx`, `client/src/components/styles/Popup.css` et les textes `achievements` de `client/src/locales/{fr,en}.json`.

| Achievement | Déclencheur |
|---|---|
| Hidden Page | ouvre la page des achievements |
| Very Interesting Portfolio | reste une minute sur le portfolio |
| Burning Eyes | affiche le site en mode clair |
| Explorer | visite toutes les pages visibles |
| &copy; | clique trois fois sur le copyright |
| Thats me | tape le prénom du propriétaire, sans accents ni majuscules |
| Project Hopper | ouvre 3 projets |
| The Curator | ouvre tous les projets |
| Back for More | revient un autre jour |
| Regular Visitor | vient 3 jours différents |
| Portfolio Enjoyer | 42 visites |
| Recruiter, Nerd | arrive avec `utm_source=linkedin` ou `github` |
| Konami Code | tape le code |
| Lost Page | tombe sur une 404 du portfolio |
| Cheater | déclenche à la main l'évènement depuis la console ; efface la progression |
| Achievement Hunter | débloque tous les autres, sauf Cheater |

Laisse de côté Snake Git et Wrong Password, qui dépendent d'éléments absents ici, et Space Invader, lié à un projet précis.

**À adapter, l'original suppose un seul site :**

- **Stockage par portfolio.** Tous les portfolios partagent la même origine, donc le même `localStorage`. Préfixe chaque clé par le portfolio, sinon la progression passe de l'un à l'autre.
- **Achievements impossibles.** N'affiche pas et ne compte pas ceux qui ne peuvent pas être débloqués : Burning Eyes si le mode n'est pas `auto`, Project Hopper sous 3 projets publiés, The Curator sous 4, Explorer si une seule page est visible. Le total et Achievement Hunter en tiennent compte.
- **Cheater** n'est ni affiché ni compté dans le total tant qu'il n'est pas débloqué. Remplace son `alert()` par la notification habituelle.
- **Clavier** : ignore la saisie dans un champ de formulaire.
- **Discrétion** : une notification à la fois, jamais dans les 3 premières secondes, sans bloquer la page ni prendre le focus. Respecte `prefers-reduced-motion` et annonce-la avec `aria-live="polite"`.

**Réglage.** Dans `portfolio-config.schema.json`, ajoute la propriété facultative `achievements`, un booléen, `false` si elle est absente : tout le monde ne veut pas de notifications devant un recruteur. Active-la pour `firedrox` dans les données de démo, pas pour `demo`.

**Page.** `/<pseudo>/achievements`, en `noindex`, absente du menu et du sitemap, 404 si le réglage est désactivé. Ajoute `achievements` à la liste des pages dans la spec. Les cartes verrouillées montrent un indice, jamais la solution. Sans JavaScript, la page affiche la liste verrouillée.

**Modèles.** C'est un composant de la plateforme, `platform/achievements`, avec son script : aucun JavaScript dans les modèles. Il utilise les variables CSS communes pour s'accorder à chaque style. Un modèle peut fournir `achievements.liquid` ; sinon la plateforme affiche une page par défaut dans son `layout.liquid`. Fais une version soignée pour Signature et garde la page par défaut pour Minimal.

**Vie privée.** Tout reste dans le navigateur du visiteur : aucun appel au serveur, aucune table, aucun cookie.

## Achievements personnalisés (offre Pro, v2)

Documentation seulement : aucun code avant la [v2](roadmap-v2.md).

Le propriétaire choisit un emoji, un nom, une description, un indice et **un déclencheur dans une liste fermée**. Jamais de JavaScript écrit par l'utilisateur.

| Déclencheur | Valeur |
|---|---|
| `secret_word` | un mot tapé au clavier |
| `page_visited` | `about`, `projects` ou `contact` |
| `project_opened` | un projet |
| `project_event` | un projet et un code qu'il envoie, par exemple un boss battu dans un jeu |
| `projects_viewed` | un nombre de projets |
| `visit_days` | un nombre de jours |
| `time_spent` | un nombre de secondes |
| `utm_source` | une origine, par exemple `entreprise-x` |

Pour `project_event`, le projet appelle `window.parent.postMessage({ type: "nidfolio:achievement", code: "boss-battu" }, "*")`. La page n'accepte le message que si `event.source` est l'iframe du lecteur de ce projet (`event.origin` vaut `"null"`, l'origine d'un projet étant opaque), et ne débloque que les achievements liés à ce projet.

Les textes sont échappés comme le reste du contenu. Les conditions sont visibles dans le code de la page : c'est un jeu, pas une protection.

Crée `docs/schema/004-achievements-pro.sql` avec ce contenu exact, sans l'appliquer. Il est indépendant de `002` et `003`.

```sql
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
```

## Vérifications

Dans un navigateur, sur l'application lancée :

- [ ] Sur `/firedrox`, le code Konami, le prénom tapé, 3 projets ouverts et la page cachée débloquent chacun leur achievement, une seule fois, et la progression reste après rechargement.
- [ ] Avec les achievements activés temporairement sur `demo`, débloquer sur l'un ne change rien sur l'autre.
- [ ] Sur `/demo` avec le réglage désactivé : aucun script d'achievements chargé, et la page répond 404.
- [ ] Signature et Minimal affichent la notification et la page dans leur style, en clair, en sombre et à 390 px.
- [ ] Aucune requête réseau liée aux achievements, aucune erreur CSP ni erreur dans la console.
- [ ] Tests unitaires des déclencheurs et des achievements impossibles. Lint, tests et build passent.
