# Nidfolio : spécification

## Produit

Un étudiant en informatique crée un vrai site portfolio en quelques minutes pour ses candidatures de stage ou d'alternance. Il remplit son contenu une fois, choisit un modèle, et peut en changer sans rien ressaisir. Ses projets web sont **jouables directement dans la page**.

| | Gratuit | Pro (activé à la main) |
|---|---|---|
| Projets | 5 | illimités |
| Taille d'un projet | 50 Mio | 250 Mio |
| Stockage | 100 Mio | 500 Mio |
| Modèle | au choix parmi les modèles gratuits, couleurs et polices réglables | en plus, le modèle Signature ; HTML/CSS modifiable, y compris via un MCP |

Les limites viennent de la table `plans`, jamais du code.

L'offre Pro s'active compte par compte en base (`users.plan = 'pro'`), sans paiement pour l'instant. Ses limites s'appliquent déjà ; la modification du HTML/CSS et le MCP ne sont pas encore faits.

## Pages d'un portfolio

| URL | Contenu | Masquable |
|---|---|---|
| `/<pseudo>` | accueil, accroche, disponibilité, projets mis en avant | non |
| `/<pseudo>/about` | présentation, parcours, compétences | oui |
| `/<pseudo>/projects` | liste des projets publiés | oui |
| `/<pseudo>/projects/<slug>` | projet jouable, description, stack, contributeurs | avec `projects` |
| `/<pseudo>/projects/<slug>/play` | le projet jouable en pleine page, sous un bandeau de la plateforme | avec `projects`, pour un projet qui a des fichiers |
| `/<pseudo>/contact` | e-mail public et liens | oui |
| `/<pseudo>/achievements` | page cachée : progression et cartes des achievements ; en `noindex`, absente du menu | 404 tant que le réglage `achievements` est désactivé |

Langue : `default_locale`, ou `?lang=en` si la traduction existe. Un texte absent dans la langue demandée retombe sur la langue par défaut.

**Pleine page** : une page de la plateforme, la même pour tous les modèles, en français ou en anglais. Sous un bandeau de 48 px (lien vers le portfolio, nom du projet, « Relancer », « Plein écran » et « Signaler »), le projet occupe toute la hauteur restante, sans défilement de la page. Sans JavaScript, elle dit que le projet en a besoin et garde le lien vers le portfolio. Un projet sans fichiers, inconnu ou masqué, un brouillon, un portfolio suspendu et une page `projects` masquée répondent 404. La page d'un projet jouable propose « Ouvrir en pleine page » et « Copier le lien », qui copie l'adresse de la pleine page.

Les déclencheurs, le réglage, la confidentialité et la suite Pro de la page cachée sont décrits dans [achievements.md](achievements.md). Elle garde la langue demandée, comme les autres pages.

Un pseudo compte 3 à 30 caractères parmi `a-z`, `0-9` et `-`, sans trait d'union au début ni à la fin ; une majuscule est refusée, jamais convertie. La base, le rendu et l'API appliquent la même règle.

Les pseudos réservés sont refusés dans le code : `admin`, `api`, `app`, `assets`, `about`, `contact`, `login`, `logout`, `projects`, `settings`, `static`, `support`, `www`, etc.

## Accueil du produit et page 404

**Accueil** : `SITE_ORIGIN/`, facultativement avec `?lang=fr` ou `?lang=en`. La page présente le produit, mène à la connexion (`<APP_ORIGIN>/login`), annonce que l'inscription est ouverte à tous avec un compte GitHub et que la première connexion crée le compte (quand les inscriptions sont [fermées](#sécurité), elle dit à la place qu'elles le sont et que les comptes existants se connectent toujours) et montre un exemple : le portfolio publié dont `EXAMPLE_PORTFOLIO` donne le pseudo, [ouvert dans un cadre](#exemple-de-laccueil) avec son nom et son accroche. Variable absente ou vide, portfolio inconnu, brouillon, suspendu ou illisible : la section disparaît et la page répond 200. Les limites annoncées de l'offre gratuite (projets, taille par projet, stockage) viennent de la table `plans`, le nombre de modèles gratuits et le nom des modèles Pro de la table `templates`. Indexable, avec la CSP des portfolios sans nonce, sauf `frame-src 'self'` pour le cadre. Son seul script, `/assets/platform/landing.js`, sert aux démonstrations de la page (adresse tapée, mini-jeu, faux import, langues, changement de modèle sans perdre la page ouverte, largeur téléphone) : sans lui la page se lit, les démonstrations sont masquées et les modèles se changent toujours. Le nom et les domaines viennent de la configuration. Avec les pages légales et les adresses d'[indexation](#indexation), ce sont les seules adresses propres au produit sur ce domaine. La racine ne demande aucun pseudo réservé, et `legal`, `privacy` et `terms` font partie des pseudos réservés.

**Pages légales** : `SITE_ORIGIN/legal` (mentions légales), `/privacy` (confidentialité) et `/terms` (conditions d'utilisation), sans session et sans script. Chaque page ouvre sur le sommaire de ses sections, à gauche du texte à partir de 960 px de large et au-dessus en dessous. Langue, en-têtes, CSP, adresse canonique, alternates et absence de cookie : comme l'accueil. Le pied de page de l'accueil et de ces trois pages les lie, comme la page de connexion et toutes les pages du dashboard affiché avec une session (dans un nouvel onglet, en français). L'identité de l'éditeur vient de la configuration, jamais du dépôt : `LEGAL_PUBLISHER`, `LEGAL_CONTACT_EMAIL` (adresse e-mail valide, 254 caractères au plus) et `LEGAL_HOST`, obligatoires en production, où le serveur refuse de démarrer sans elles ; `LEGAL_NETWORK_PROVIDER`, facultative, nomme la société qui relaie le trafic devant le serveur, sur les mentions légales et la page de confidentialité. Hors production, une valeur absente s'affiche comme « non configuré » et la page répond 200. Quand `BUGSINK_DSN` est une adresse valide, la page de confidentialité décrit aussi le [suivi des erreurs](#sécurité) et nomme Discord parmi les destinataires. Quand les trois variables `CLOUDFLARE_*` sont renseignées, elle décrit aussi l'[import de CV](#import-de-cv) (texte envoyé sans e-mail ni téléphone à Cloudflare Workers AI, possiblement hors de l'Union européenne, modèle nommé, PDF non conservé, proposition gardée 24 heures environ, version d'avant gardée 7 jours), et sa date est alors au moins `CV_IMPORT_UPDATED_ON`. Chaque page affiche sa date de mise à jour (`LEGAL_UPDATED_ON`). La version française fait foi.

**Tout changement des données enregistrées, des cookies, du stockage dans le navigateur ou des journaux met à jour la page de confidentialité, en français et en anglais, ainsi que sa date.** La durée de 30 jours annoncée pour les sauvegardes est celle des sauvegardes du serveur (FOLIO-15) : le projet n'en fait pas. La page annonce aussi 6 mois au plus pour les journaux (serveur, dashboard et relais), et pour les e-mails du contact après le dernier échange. Le code n'efface ni les uns ni les autres : la rotation des journaux se règle sur le serveur, les e-mails s'effacent dans la boîte du contact.

**Langue** de l'accueil, des pages légales et de la 404 : `?lang` s'il vaut `fr` ou `en`, sinon l'en-tête `Accept-Language`, sinon le français.

**404** : elle propose « Retour à l'accueil » (`/?lang=<langue>`). Sous un portfolio publié, « Voir ce portfolio » (`/<pseudo>?lang=<langue>`) vient en premier, que les achievements soient activés ou non ; jamais dans un aperçu. Un pseudo inconnu, réservé ou invalide, un brouillon et un portfolio suspendu répondent exactement la même chose : statut, en-têtes et contenu, où ni le pseudo ni l'adresse demandés ne sont écrits. Une erreur 5xx ne propose aucun lien.

### Exemple de l'accueil

`SITE_ORIGIN/_example/<modèle>` rend le seul portfolio d'exemple dans le modèle demandé, y compris un modèle Pro et en production, avec les mêmes pages que le portfolio public (`/about`, `/projects`, `/projects/<slug>`, leur pleine page, `/contact`, `/achievements`) et `?lang`. Le cadre s'ouvre sur le modèle choisi par le propriétaire. Comme un [aperçu](#aperçu-privé), ces pages ne comptent aucune vue, ne chargent pas les succès et n'ont ni « Signaler » ni « Copier le lien ». Elles portent `frame-ancestors 'self'` et `X-Robots-Tag: noindex, nofollow`. Modèle inconnu, ou exemple absent : 404. Le `?template=` des portfolios publics reste ignoré en production.

## Images de partage

Chaque page d'un portfolio annonce aux réseaux sociaux et aux messageries une image JPEG de 1200 × 630, avec les balises Open Graph et Twitter écrites par `platform/share-tags` : adresse absolue, dimensions et texte alternatif dans la langue de la page. La pleine page d'un projet reprend le titre, la description et l'image de la page du projet, avec sa propre adresse en `og:url`. Les adresses sont toujours les adresses publiques, dans un aperçu aussi.

| URL | Contenu de l'image | Annoncée par |
|---|---|---|
| `/assets/portfolios/<pseudo>/share.jpg` | nom, accroche, avatar en rond | toutes les pages, sauf celles des projets |
| `/assets/portfolios/<pseudo>/projects/<slug>/share.jpg` | nom du projet, description, auteur, vignette | la page du projet et sa pleine page |

`?lang=en` demande l'autre langue, comme pour les pages. Le paramètre `v` change avec l'image ; le serveur l'ignore.

**Pages du produit.** L'accueil, les pages légales et le dashboard annoncent la même image, `/assets/share.jpg` sur `SITE_ORIGIN` : le nom du produit, l'accroche de l'accueil et l'hôte des portfolios, sur la palette sombre du produit, sans image source. `?lang=en` demande l'anglais, sinon l'image est en français. Elle suit les mêmes règles de texte, de cache et de charge que les autres. Le dashboard l'annonce par des balises écrites en français à la construction de son image.

**Apparence.** Couleurs et polices viennent du modèle et des réglages enregistrés du portfolio, jamais de `?template=`. En mode `auto`, la palette sombre est utilisée. Le pied de l'image donne l'auteur (projet seulement) et l'adresse `<hôte du site>/<pseudo>`. Sans avatar ni vignette, le texte prend toute la largeur.

**Texte.** Le serveur écrit l'image en SVG puis la convertit avec `sharp`. Le SVG ne contient aucun `<text>` : le texte est transformé en tracés avec les polices de la plateforme, jamais celles du système, pour un rendu identique partout. Aucune saisie n'entre dans le balisage et aucune ressource externe n'est chargée. La police choisie est complétée par Inter ; un caractère absent de ces polices est remplacé par sa lettre sans accent, sinon retiré (emoji, chinois, japonais, arabe et caractères invisibles compris). Un nom sans lettre ni chiffre affichable est remplacé par le pseudo, ou par le slug du projet. L'espace devant une virgule est supprimée. Les lignes se coupent aux espaces et après le trait d'union d'un mot composé ; un mot plus large que la ligne continue à la ligne suivante, et le nom passe d'abord à une taille plus petite. Il y a 3 lignes au plus pour le nom et pour l'accroche ou la description, 1 pour l'auteur et l'adresse. Le texte trop long finit par un seul `…`, à la fin de la dernière ligne, qui est coupée entre deux mots ou après un trait d'union ; elle n'est coupée dans un mot que si ce mot, seul, est plus large qu'elle.

**Image source.** L'avatar ou la vignette vient du stockage (10 Mio et 25 millions de pixels au plus, 10 secondes au plus), avec les mêmes contrôles que les envois. Absente ou illisible, l'image de partage est faite sans elle et un avertissement est journalisé, sans la clé du fichier.

**Cache.** Les images sont gardées en mémoire, 32 Mio au plus. Leur version est calculée à partir de ce qui est dessiné : contenu, couleurs, polices, langue et fichier source. Des demandes simultanées ne la génèrent qu'une fois, et un échec n'est jamais gardé. Les réponses portent `Cache-Control: no-cache` et cette version en `ETag` : la visibilité est vérifiée à chaque requête, et une version déjà connue reçoit 304 sans génération. Les réseaux sociaux gardent leur propre copie, hors de notre contrôle.

**Charge.** Une seule génération à la fois par processus, 20 au plus attendent leur tour ; au-delà, 503. Cette file est distincte de celle des envois d'images.

**404 et pannes.** Brouillon, portfolio suspendu, pseudo inconnu, projet masqué ou inconnu, page `projects` masquée : la même 404, comme pour les pages. Afficher une page ne génère jamais l'image : elle s'affiche même quand la génération échoue, et l'erreur de l'image (500 ou 503) est journalisée.

## Vues

Une vue est une page d'un portfolio publié affichée dans un navigateur avec JavaScript, pleine page d'un projet comprise. Les visites de l'étudiant et les rechargements comptent. Le jour est celui d'UTC.

Rien n'est compté au chargement par le serveur : les pages chargent le script de la plateforme `views.js`, qui envoie une seule vue par chargement, dès que la page est visible (un onglet en arrière-plan ou une page préchargée attendent d'être affichés). Ne comptent pas : les robots d'aperçu de lien, l'aperçu privé, un brouillon, un portfolio suspendu, la 404 et l'accueil du produit.

| Route | Réponse |
|---|---|
| `POST <SITE_ORIGIN>/_views/<pseudo>`, sans corps ni session | 204 vide avec `Cache-Control: no-store`, que le pseudo soit publié, en brouillon, suspendu, inconnu, réservé ou mal formé ; 403 sans l'`Origin` attendu, 429 au-delà de la limite (voir [Sécurité](#sécurité)). Comme ailleurs, une adresse mal encodée (`%` invalide) reçoit 400 |
| `GET /api/portfolio/views` | `{days: 30, total}` : les vues du portfolio du compte sur les 30 derniers jours, aujourd'hui compris. 401 sans session, 404 sans portfolio. Aucun identifiant n'est accepté |

L'écriture est une seule instruction SQL, qui vérifie que le portfolio est publié et ajoute 1 à la ligne du jour : des vues simultanées ne se perdent pas, et un portfolio a au plus une ligne par jour. Un échec ne touche jamais la page : la route répond quand même 204 et le journal ne garde que le code de l'erreur.

## Signaler

Tout visiteur peut signaler un portfolio ou un projet, sans compte. Le formulaire vit sur l'origine de l'application : la CSP des portfolios ne s'ouvre pas à Turnstile. Chaque page d'un portfolio porte en pied de page un lien « Signaler ce portfolio », ou « Signaler ce projet » sur une page projet (voir le [contrat](#contrat--les-variables-dun-modèle)), vers `<APP_ORIGIN>/report?portfolio=<pseudo>[&project=<slug>]&lang=<langue>`. La pleine page d'un projet porte dans son bandeau « Signaler », vers la même adresse que la page du projet. Un aperçu privé n'a pas ce lien.

**La page `/report`** du dashboard est publique, que la session soit absente, ouverte, en cours de lecture ou en échec. Elle est en français ou en anglais : `lang=fr|en`, sinon la langue préférée du navigateur (anglais seulement s'il passe avant le français) ; on en change sans perdre la saisie. La cible vient de l'adresse et s'affiche en texte, avec l'adresse complète de la page, sans jamais vérifier qu'elle existe ; absente ou mal formée, la page n'a pas de formulaire et renvoie au lien « Signaler ». Le formulaire demande un motif, et propose un message de 1000 caractères au plus et une adresse e-mail, facultatifs, avec l'usage de l'adresse expliqué. Le script de Turnstile n'est chargé que sur cette page, quand le formulaire est affiché. Après tout échec, la saisie reste en place et la vérification repart (un jeton ne sert qu'une fois) ; après l'envoi, une confirmation remplace le formulaire, la même quelle que soit la cible.

| Route | Réponse |
|---|---|
| `GET /api/reports/challenge` | 200 et `{siteKey}`, la clé publique de Turnstile |
| `POST /api/reports` avec `{portfolio, project?, reason, message?, email?, turnstileToken}` | 204 vide. 400 avec `field` pour une saisie refusée, 400 avec `code: "challenge_failed"` pour un jeton absent, faux ou déjà utilisé, 503 avec `code: "challenge_unavailable"` si Turnstile ne peut pas le vérifier, 403 sans l'`Origin` attendu, 429 au-delà de la limite, 500 si l'enregistrement échoue |

`reason` vaut `phishing`, `malware`, `impersonation`, `illegal` ou `other`. `message` et `email` absents, `null` ou blancs sont enregistrés `NULL`. Les réponses portent `Cache-Control: no-store`. La limite de débit, la validation puis la vérification du jeton précèdent l'écriture : la cible n'est lue qu'ensuite.

**Alerte** : quand un signalement est enregistré et que sa cible (le portfolio, ou ce projet) n'a pas d'autre signalement ouvert, un événement part vers Bugsink avec le numéro du signalement, son motif et le lien `<APP_ORIGIN>/admin`, sans le pseudo, le titre, le message ni l'adresse e-mail. Son empreinte est propre au signalement : une alerte par cible à traiter, même si un ancien problème reste ouvert dans Bugsink. Un signalement d'un projet supprimé ne compte pas pour son portfolio. Deux signalements simultanés d'une même cible envoient une seule alerte. La réponse reste la même 204, sans attendre Bugsink : si Bugsink est en panne, le signalement est enregistré et l'alerte est perdue, la page d'administration reste la référence.

**Enregistré** : une copie du pseudo, et pour un projet son slug et son titre, prise par l'instruction SQL qui écrit la ligne, avec le motif, le message et l'e-mail. La cible reste identifiable après la suppression du projet ou du portfolio. Une cible inconnue, réservée ou mal formée, un brouillon, un portfolio suspendu, un projet inconnu ou masqué : même réponse 204, et rien n'est enregistré.

## Indexation

| Route de `SITE_ORIGIN` | Réponse |
|---|---|
| `/robots.txt` | `User-agent: *` avec un `Disallow:` vide, puis, en production, `Sitemap: <SITE_ORIGIN>/sitemap.xml` |
| `/sitemap.xml` | toujours un index des fichiers `<SITE_ORIGIN>/sitemap-<n>.xml`, `n` à partir de 1 |
| `/sitemap-<n>.xml` | les adresses, 10 000 au plus par fichier ; 404 pour un fichier qui n'existe pas |

Le sitemap contient les portfolios publiés, leurs pages visibles et, tant que la page `projects` est visible, leurs projets publiés. Rien d'autre : ni brouillon, ni portfolio suspendu, ni page ou projet masqué, ni achievements, ni aperçu, ni accueil du produit ou page légale. Un portfolio dont le pseudo est devenu réservé ou invalide est omis ; un portfolio aux réglages illisibles aussi, avec son identifiant dans le journal, sans faire échouer le sitemap.

Chaque adresse est l'adresse canonique de la page dans une langue. Un portfolio en deux langues a une entrée par langue, et chaque entrée liste les deux en `hreflang`, la sienne comprise, sans `x-default`, comme les pages. Pas de `lastmod`.

La pleine page d'un projet a pour adresse canonique la page du projet, sans `hreflang` : elle n'est pas dans le sitemap.

Le sitemap est généré à la première demande, par lots de portfolios, gardé compressé en mémoire et regénéré à la première demande une heure après le début de la génération précédente : un portfolio dépublié en sort au bout d'une heure au plus. Une génération échouée n'est pas gardée et une génération périmée n'est pas servie à sa place : la réponse est 500 et la demande suivante réessaie. Les fichiers sont envoyés en gzip au client qui l'accepte, avec `Cache-Control: no-cache`.

`X-Robots-Tag: noindex, nofollow` est sur toutes les réponses de l'origine de l'application, page de connexion comprise, et de l'origine des projets, ainsi que sur celles d'un hôte inconnu. L'origine du site ne le porte que sous `/_preview`, sauf hors production, c'est-à-dire avec un `NODE_ENV` différent de `production`, où toutes ses réponses le portent : rien n'y est indexable. `robots.txt` ne bloque rien, ni hors production ni sous `/_preview` : un robot qui ne peut pas lire une page ne voit jamais son `noindex`.

## Architecture

- `backend/` : NestJS + TypeORM + MariaDB 11, conventions de NestWiki. API sous `/api`, et rendu des portfolios.
- `frontend/` : React + Vite + Tailwind + shadcn/ui. **Le dashboard uniquement**, jamais les portfolios.
- `templates/<slug>/` : un modèle.
- Stockage S3 (RustFS) : images et projets statiques.

Trois origines, choisies selon l'en-tête `Host` et configurées par `APP_ORIGIN`, `SITE_ORIGIN` et `PROJECTS_ORIGIN`. Le nom affiché vient de `APP_NAME`.

| Rôle | Développement | Production |
|---|---|---|
| Application et API | `app.localhost:3000` (API), `app.localhost:5173` (React) | `app.<domaine>` |
| Portfolios | `localhost:3000/<pseudo>` | `<domaine>/<pseudo>` |
| Projets jouables | `<public_id>.localhost:3000` | `<public_id>.<domaine>` |
| Aperçu privé | `localhost:3000/_preview/<jeton>` | `<domaine>/_preview/<jeton>` |
| Projets d'un aperçu | `<identifiant temporaire>.localhost:3000` | `<identifiant temporaire>.<domaine>` |

Un hôte inconnu répond 404. **Un seul nom de domaine suffit** : `PROJECTS_ORIGIN` peut être égal à `SITE_ORIGIN`, et chaque projet est alors un sous-domaine direct des portfolios. C'est le bac à sable (voir [Sécurité](#sécurité)) qui isole les projets, pas le nom de domaine ; un domaine distinct, ou `projects.<domaine>`, reste accepté. Seul un identifiant de 16 caractères est pris pour un projet : `app` et les sous-domaines réservés ne le sont jamais.

Le serveur refuse de démarrer si l'hôte d'`APP_ORIGIN` est celui de `SITE_ORIGIN` ou de `PROJECTS_ORIGIN`, si l'hôte d'`APP_ORIGIN` ou de `SITE_ORIGIN` peut se lire comme celui d'un projet et, en production, si `PROJECTS_ORIGIN` est un sous-domaine d'`APP_ORIGIN`.

## API du portfolio

Toutes ces routes exigent une session, sinon 401. Un compte a au plus un portfolio, toujours retrouvé par la session : aucune route n'accepte d'identifiant de portfolio.

| Route | Réponse |
|---|---|
| `GET /api/portfolio/username-availability?username=…` | `{status}` : `available`, `invalid`, `reserved` ou `taken` (brouillons compris) |
| `GET /api/templates` | `[{slug, name, defaults}]` : les seuls modèles que l'offre du compte permet de choisir |
| `POST /api/portfolio` avec `{username, template, acceptsTerms}` (`template` = slug, `acceptsTerms` = `true`) | 201 et la description du portfolio |
| `GET /api/portfolio` | la description du portfolio, ou 404 s'il n'existe pas |
| `PATCH /api/portfolio/appearance` avec `{template, config}`, au moins l'un des deux | la description à jour |
| `PUT /api/portfolio/publication` | publie, et donne la description à jour |
| `DELETE /api/portfolio/publication` | repasse en brouillon, et donne la description à jour |
| `PUT /api/portfolio/link-copy` | 204 : note la [première copie du lien](#apparence-et-publication) |
| `GET /api/portfolio/profile` | le profil |
| `PATCH /api/portfolio/profile` avec les seuls champs à changer | le profil à jour |
| `PUT /api/portfolio/availability` avec `{lookingFor, availableFrom, durationMonths}` | le profil à jour |
| `DELETE /api/portfolio/availability` | le profil, sans disponibilité |
| `PUT /api/portfolio/links` avec `{links}` | le profil à jour |
| `GET /api/portfolio/avatar` | l'image de l'[avatar](#avatar), ou 404 sans avatar |
| `PUT /api/portfolio/avatar` avec un formulaire `multipart` d'un seul fichier `file` | 204 |
| `DELETE /api/portfolio/avatar` | 204, même sans avatar |

`acceptsTerms` confirme que l'utilisateur a au moins 15 ans et accepte les conditions d'utilisation. Absent ou différent de `true`, la réponse est 400 avec `field: "acceptsTerms"` et rien n'est créé. La date de l'acceptation, donnée par le serveur, est enregistrée dans `users.terms_accepted_at` avec le portfolio, dans la même transaction ; seul l'[export](#api-du-compte) la renvoie.

La description contient `username`, `status`, `suspensionReason` (motif de la [suspension](#api-dadministration), `null` hors suspension ; aucune route du propriétaire ne l'écrit), `displayName`, `headline`, `defaultLocale`, `url` (adresse publique), `template` (`slug`, `name`, `defaults`), `config` (les réglages enregistrés) et `firstPublishedAt` (date ISO 8601 de la première publication, ou `null`).

`defaults` vaut `{mode, colors, fonts}`, lus dans le `theme.json` du modèle : les valeurs qui s'appliquent quand `config` ne les remplace pas. Il est aussi donné pour le modèle retiré d'un portfolio qui l'utilise déjà.

Un modèle est au choix s'il est `available` et que son `min_plan` vaut `free` ou l'offre du compte.

Un portfolio naît en `draft`, donc invisible, avec le pseudo comme nom, la langue `fr`, la seule accroche française « Bienvenue sur mon portfolio » et les réglages `{"version": 1}`.

Une erreur a le corps `{error}`, avec `field` quand un champ est en cause :
- 400 : champ inconnu, absent, trop long ou de mauvais type ; pseudo invalide ou réservé (`username`) ; modèle inconnu, retiré ou réservé à une autre offre (`template`, même message dans les trois cas).
- 409 : pseudo déjà pris (`username`) ; compte qui a déjà un portfolio (sans `field`).

### Apparence et publication

Ces trois routes répondent 200 avec la description du portfolio, et 404 si le compte n'a pas de portfolio. Les deux routes de publication n'ont pas de corps.

**Apparence.** `config` est le réglage complet, au format de `portfolio-config.schema.json` : il **remplace** celui enregistré, sans fusion, et `{"version": 1}` revient aux valeurs du modèle. Sans `config`, les réglages ne changent pas ; sans `template`, le modèle non plus. Changer de modèle ne modifie ni le contenu ni les réglages. Le modèle actuel est toujours accepté, même retiré ou réservé depuis à une autre offre ; une fois quitté, il n'est plus au choix. Des réglages invalides, ou de plus de 4 000 caractères une fois écrits en JSON compact, reçoivent 400 (`config`), un modèle indisponible 400 (`template`), et rien n'est enregistré, pas même la partie valide. Un portfolio suspendu garde le droit de changer d'apparence, comme de profil.

**Publication.** Publier demande un nom et une accroche dans la langue par défaut, sinon 409 avec `{error, missing}`, où `missing` liste `displayName` et `headline`. Publier un portfolio déjà publié, ou dépublier un brouillon, ne change rien. Un portfolio suspendu ne peut ni être publié ni repasser en brouillon : 403 avec `{error: "This portfolio is suspended"}`. Dès la requête suivant la dépublication, ses pages, ses images et ses projets jouables répondent 404.

**Date de première publication.** Elle est écrite à la première publication faite par l'API, puis jamais modifiée : dépublier et republier la garde. Elle n'est jamais inventée : un portfolio déjà publié sans date (avant son ajout) la garde vide pour toujours, même dépublié puis republié.

**Date du premier lien copié.** Le dashboard appelle `PUT /api/portfolio/link-copy`, sans corps, au clic sur « Copier mon lien ». La date est écrite au premier appel sur un portfolio publié, puis jamais modifiée : copier à nouveau, dépublier et republier la gardent. Sur un brouillon, un portfolio suspendu ou une date déjà écrite, la réponse est 204 sans rien changer ; sans portfolio, 404. La description du portfolio ne donne pas cette date : seul l'[export](#api-du-compte) la renvoie.

### Profil, disponibilité et liens

Ces cinq routes répondent 200 avec le même profil complet, et 404 si le compte n'a pas de portfolio. Aucune réponse ne contient d'identifiant ni de position.

| Champ du profil | Contenu |
|---|---|
| `displayName` | nom affiché |
| `headline`, `bio`, `about` | accroche, présentation courte et « à propos » : `{fr, en}`, toujours avec les deux clés, `null` pour un texte absent |
| `location`, `contactEmail` | lieu et e-mail public, ou `null` |
| `defaultLocale` | `fr` ou `en` |
| `availability` | `null`, ou `{lookingFor, availableFrom, durationMonths}` |
| `links` | `[{kind, label, url}]`, dans l'ordre d'affichage |
| `hasAvatar` | `true` si le portfolio a un [avatar](#avatar) ; sa clé de stockage n'est jamais donnée |

**`PATCH` du profil.** Un champ absent reste inchangé, comme une langue absente d'un texte traduit : `{"bio": {"fr": "…"}}` garde la présentation anglaise. `null` ou un texte blanc l'efface. Le corps et chaque texte traduit doivent contenir au moins une clé. `displayName` n'est pas effaçable.

**Textes.** Les espaces de début et de fin sont retirés, et un texte vide devient `null`, jamais une chaîne vide. L'accroche est obligatoire dans la langue par défaut (`headline`) : l'effacer, ou passer à une langue sans accroche, est refusé. Changer de langue en envoyant son accroche dans la même requête est accepté. Les textes anglais sont facultatifs.

**Disponibilité.** `PUT` remplace le tout : `lookingFor` est obligatoire (`internship`, `apprenticeship`, `job` ou `freelance`), une date ou une durée absente vaut `null`. `availableFrom` est une date réelle `AAAA-MM-JJ`, de 2000 à 2099 ; une date passée est acceptée et s'affiche comme disponible dès maintenant. `durationMonths` est un entier de 1 à 60. `DELETE` efface le type, la date et la durée, même s'il n'y a déjà plus rien.

**Liens.** `PUT` remplace toute la liste, dans l'ordre envoyé, en une transaction ; une liste vide les retire tous. Chaque lien a un `kind` (`github`, `linkedin`, `website` ou `other`), un `label` non blanc et une `url` en `https`, sans nom d'utilisateur ni mot de passe. L'adresse est enregistrée sous sa forme normalisée, qui doit tenir dans la limite.

**E-mail public.** Partie locale parmi `A-Za-z0-9._+-`, puis un domaine avec au moins un point, dont la dernière partie commence par une lettre. La liste est volontairement stricte : les modèles placent l'adresse telle quelle dans `mailto:`.

| Limite | Valeur |
|---|---|
| `displayName`, `location` | 80 caractères |
| `headline`, `bio`, `about`, par langue | 160, 600 et 5 000 caractères |
| `contactEmail` | 254 caractères |
| `links` | 10 liens |
| `label`, `url` d'un lien | 60 et 500 caractères |

Les longueurs se comptent avant le retrait des espaces. Un refus répond 400 avec, dans `field`, le champ de premier niveau (`bio` pour un texte anglais trop long, `links` pour une adresse refusée), ou le nom de la clé inconnue ou absente. Un corps vide ou qui n'est pas un objet n'a pas de `field`.

### Avatar

Ces trois routes répondent 404 si le compte n'a pas de portfolio, et n'agissent que sur le portfolio de la session.

**Fichier accepté.** JPEG, PNG, WebP ou GIF, reconnu à son contenu : ni son nom ni le type annoncé ne comptent. Il pèse 10 Mio au plus, limite appliquée pendant la réception, et fait 25 millions de pixels et 16 384 pixels de côté au plus, lus dans son en-tête avant tout décodage. Un SVG, une page HTML, un autre format, un fichier tronqué ou dont le traitement dépasse 10 secondes sont refusés.

**Image enregistrée.** L'envoi est décodé puis réencodé en WebP de 512 × 512 pixels en sRGB : orientation EXIF appliquée, recadrage centré au carré, petite image agrandie, transparence gardée. D'une image animée, seule la première image est gardée. Aucune métadonnée n'est conservée (position GPS comprise). Le fichier d'origine n'est ni conservé ni servi. L'avatar ne compte pas dans le quota de stockage.

**Charge.** Un envoi ou un retrait à la fois par compte : un autre reçoit 409. Le serveur décode une seule image à la fois par processus, 20 au plus attendent leur tour ; au-delà, 503.

**Remplacement.** La nouvelle image va sous une nouvelle clé, le portfolio bascule dessus en base, puis l'ancienne est effacée. Si le stockage ou la base tombe en panne, l'ancien avatar reste et le nouveau fichier est effacé. Si la base ne permet plus de savoir lequel est désigné, le nouveau fichier est gardé : le [nettoyage périodique](#fichiers-jouables) l'effacera s'il ne sert pas.

**Visibilité.** `GET /api/portfolio/avatar` donne au propriétaire son avatar, que le portfolio soit en brouillon, publié ou suspendu, avec `Cache-Control: no-store`. L'adresse publique ne répond que pour un portfolio publié, sinon 404.

Une erreur a le corps `{error}`, avec `field` quand un champ est en cause :
- 400 : formulaire absent, incomplet ou mal formé, ou fichier qui n'est pas une image acceptée et lisible (`file`).
- 404 : compte sans portfolio ; `GET` sans avatar.
- 409 : envoi déjà en cours.
- 413 : fichier trop lourd, ou image de trop de pixels (`file`).
- 429 : limite d'envoi d'images du compte atteinte, partagée avec les vignettes (voir [Sécurité](#sécurité)).
- 500 : stockage ou base en panne.
- 503 : trop d'images en attente de traitement.

### Parcours et compétences

Les étapes du parcours sont sous `/api/portfolio/path-steps`, les compétences sous `/api/portfolio/skills`. Les deux ont les mêmes six routes, qui répondent 404 si le compte n'a pas de portfolio.

| Route | Réponse |
|---|---|
| `GET /api/portfolio/path-steps` | les étapes, dans l'ordre d'affichage |
| `GET /api/portfolio/path-steps/:id` | une étape |
| `POST /api/portfolio/path-steps` | 201 et l'étape, placée en dernier |
| `PATCH /api/portfolio/path-steps/:id` avec les seuls champs à changer | l'étape à jour |
| `PUT /api/portfolio/path-steps/order` avec `{pathSteps: [id, …]}` | la liste dans le nouvel ordre |
| `DELETE /api/portfolio/path-steps/:id` | 204 |

Pour les compétences, le corps de l'ordre est `{skills: [id, …]}`. Un élément est désigné par son `id` entier, toujours cherché dans le portfolio de la session : un identifiant mal formé, inconnu ou appartenant à un autre compte donne la même 404.

**Étape.** La réponse est `{id, kind, title, place, startedOn, endedOn, description, stack}` ; `title` et `description` ont toujours les deux clés `fr` et `en`, `null` pour un texte absent.

| Champ | Contenu |
|---|---|
| `kind` | `education`, `experience` ou `next` ; obligatoire |
| `title` | `{fr, en}` avec au moins une clé, 120 caractères par langue, sans caractère de contrôle ; obligatoire, et non blanc dans la langue par défaut |
| `place` | 1 à 120 caractères, non blanc, sans caractère de contrôle ; obligatoire |
| `startedOn`, `endedOn` | date réelle `AAAA-MM-JJ`, de 1900 à 2099, ou `null` ; `endedOn` à `null` veut dire « en cours » |
| `description` | `{fr, en}`, 2 000 caractères par langue, retours à la ligne acceptés ; `null` efface les deux |
| `stack` | 20 technologies au plus, chacune de 1 à 40 caractères, non blanche, sans caractère de contrôle ; vide par défaut, remplacée en entier |

Les textes suivent les règles du profil : espaces de début et de fin retirés, texte blanc ou `null` effacé, langue absente d'un `PATCH` inchangée. La date de fin ne peut pas précéder la date de début (`endedOn`), elles peuvent être égales ; un `PATCH` d'une seule date est comparé à l'autre date enregistrée.

**Changement de langue par défaut.** La règle du titre ne s'applique qu'à la création et quand `title` est envoyé, sur le titre après fusion. Une étape sans titre dans la nouvelle langue par défaut reste donc modifiable, et la page affiche le titre de l'autre langue.

**Compétence.** La réponse est `{id, category, name}`. Les deux textes sont obligatoires à la création, non blancs, sans caractère de contrôle, de 40 caractères au plus pour la catégorie et 30 pour le nom. Un nom ne figure qu'une fois par catégorie, sans distinction de casse ni d'accents (règle de la base) : 409 sur `name`, à la création comme à la modification.

**Ordre.** La liste des compétences est plate : sur la page, les catégories apparaissent dans l'ordre de leur première compétence, et un seul ordre règle donc les catégories et leur contenu. Un nouvel élément va en dernier, et changer de catégorie garde la position. Un nouvel ordre doit contenir exactement les éléments du compte : un élément manquant, en double ou étranger donne 400 (`pathSteps` ou `skills`) et l'ordre ne change pas. Il est enregistré en une transaction, jamais à moitié.

**Limites.** 30 étapes, 100 compétences et 20 technologies par étape. Ce sont des garde-fous, les mêmes pour toutes les offres ; au-delà, 400 avec la limite dans le message, et `field: "stack"` pour les technologies.

Les autres refus répondent 400 avec le champ en cause dans `field`, et un champ inconnu est refusé. Un `PATCH` doit contenir au moins un champ.

## Import de CV

Un étudiant envoie son CV en PDF : le serveur en extrait le texte, obtient, à partir de ce texte et des liens qu'il y a trouvés, une proposition au format du portfolio, et la garde 24 heures. À cette étape, le portfolio n'est ni lu ni modifié, et il n'est pas nécessaire d'en avoir un ; seule [l'application de la proposition](#appliquer-une-proposition), ensuite, l'écrit. La [page d'accueil du dashboard](#sécurité) permet d'envoyer le CV, et sa page [`/cv-import`](#sécurité) de comparer la proposition et de l'appliquer.

| Route | Réponse |
|---|---|
| `GET /api/cv-imports` | 200 et `{available, model}` : `model` est le nom du modèle configuré, `null` quand l'import est désactivé |
| `POST /api/cv-imports`, formulaire `multipart` : `file`, le PDF, et `consent` | 201 et `{proposal, expiresAt}` |
| `GET /api/cv-imports/proposal` | 200 et `{proposal, expiresAt}`, la proposition en attente ou des `null` |
| `POST /api/cv-imports/apply` avec [les choix](#appliquer-une-proposition) | 200 et `{appliedAt, expiresAt, modified}` |
| `GET /api/cv-imports/previous-version` | 200 et `{previousVersion}`, la [version d'avant](#version-davant) ou `null` |
| `POST /api/cv-imports/previous-version/restore` avec `{discardChanges?}` | 204 |

Toutes exigent une session (401), et les `POST` l'en-tête `Origin` de l'application (403). Leurs réponses portent `Cache-Control: no-store`.

**Accord.** `consent` vaut exactement `true` : l'étudiant accepte que le texte de son CV soit envoyé à Cloudflare. Absent ou différent, la réponse est 400 avec `field: "consent"`, et le PDF n'est pas lu.

**Ordre des contrôles.**

1. Import désactivé : 404 avec `code: "cv_imports_disabled"`, avant de recevoir quoi que ce soit.
2. Un seul import à la fois par compte (409, `upload_in_progress`), puis les deux limites, pour ne pas recevoir un fichier en vain.
3. Réception du formulaire, accord, puis [extraction du texte](#extraction-du-texte).
4. Réservation de l'appel : en une transaction, les deux limites sont vérifiées à nouveau et l'appel est compté. Seul ce contrôle fait foi.
5. [Appel au modèle](#proposition-du-modèle), enregistrement de ses neurones, puis de la proposition.

**Limites.** 1 import par heure et par compte, à partir du dernier appel, et 100 par jour UTC pour tous les comptes, gardés en base. Seul un appel envoyé à Cloudflare compte, qu'il réussisse ou non : un appel que Cloudflare refuse, qui tombe en panne ou dont la réponse est inutilisable compte, et n'est jamais rendu. Un PDF refusé ne compte pas. L'heure est vérifiée avant le jour.

| Cas | Statut | `code` |
|---|---|---|
| Moins d'une heure depuis le dernier appel du compte | 429, avec `Retry-After`, les secondes à attendre | `cv_import_hourly_limit` |
| 100 appels déjà comptés ce jour-là, ou quota Cloudflare du jour épuisé | 503 | `cv_import_quota_reached` |

Le message de ce 503 est « `<APP_NAME>` is a student product with a very small budget. The AI quota is reached for today: try again tomorrow, or fill in your portfolio by hand ». Le dashboard en a la version française. S'y ajoute la limite de débit `cvImport`, gardée en mémoire, qui compte aussi les requêtes refusées (voir [Sécurité](#sécurité)).

**Proposition en attente.** Une par compte : la suivante la remplace, et un appel en échec laisse la précédente. Elle expire 24 heures après son enregistrement, à la seconde inférieure. Elle est effacée avec le compte, ou par une purge qui passe toutes les heures et retire les imports dont le dernier appel date d'une heure ou plus et qui n'ont plus de proposition valable. Elle ne figure pas dans l'export du compte, puisqu'elle expire en un jour. Après l'import, `GET /api/cv-imports/proposal` la relit, sans appel à Cloudflare ni écriture, même quand l'import est désactivé et sans demander de portfolio : `{proposal, expiresAt}` tant qu'elle est valable, `{proposal: null, expiresAt}` quand elle a expiré et n'est pas encore purgée, et les deux à `null` quand il n'y en a pas, y compris une fois appliquée.

**Totaux du jour.** Le nombre d'appels et leurs neurones sont enregistrés par jour UTC, sans identifiant de compte : ils survivent à la suppression d'un compte. Les neurones sont ceux du jour de la réservation, et sont enregistrés après un échec aussi.

### Extraction du texte

Le texte d'un CV en PDF est extrait par le serveur. Le fichier vient d'un inconnu : il est reçu dans un dossier temporaire, lu une fois, puis supprimé, sans être conservé ni transmis à un tiers. Rien de son contenu n'est journalisé.

**Limites.** Le fichier fait 5 Mo au plus, vérifiés avant qu'il soit chargé en mémoire, 10 pages au plus, vérifiées avant la lecture de la première, et 40 000 caractères au plus, texte non retenu compris : la lecture s'arrête dès que ce total est dépassé. Il doit commencer par la signature `%PDF-` et le texte obtenu doit compter au moins 50 lettres.

**Ce qui est extrait.**

- Le texte, ligne par ligne, les pages séparées par une ligne vide. Aucune ligne d'une mise en page en colonnes n'est perdue, mais l'ordre des sections n'est pas garanti.
- L'e-mail et le téléphone, retirés du texte : toutes les adresses et tous les numéros en disparaissent, et le premier de chaque est donné à part, à défaut celui d'un lien `mailto:` ou `tel:`. Les numéros reconnus sont les internationaux (`+` ou `00`, l'indicatif pouvant être entre parenthèses : `(+33)`), les numéros nationaux français et britanniques, la forme `06/12/34/56/78` comprise, et les numéros américains : `(555) 123-4567`, ou `555-123-4567` avec le même séparateur (tiret, point ou espace), précédé ou non de `1`. Sans parenthèses, un numéro américain n'est pas reconnu quand un tiret ou un point le relie à des chiffres qui le précèdent, ni, écrit avec des espaces, quand une espace le sépare d'un nombre isolé (`Python 3`) ; après `B2`, `Bac+5` ou `5/6`, il est reconnu. Son deuxième groupe ne commence pas par 0. Les traits d'union typographiques, insécables compris, et le tiret demi-cadratin valent un tiret. Un code postal de 5 chiffres ne fait pas partie du numéro qui le suit sur la ligne : après lui, un numéro américain écrit avec des espaces est reconnu. Un `+` collé à une lettre, à un chiffre ou à un autre `+` ne commence jamais un numéro, et un seul chiffre suivi d'un séparateur n'est un indicatif que pour `+1` et `+7`, ce dernier jamais devant un 0 : `Bac+5` et `niveau +3` restent devant un numéro, qui est retiré seul. Après `+` ou `00`, l'indicatif 1 demande exactement 10 chiffres de plus, dont le premier entre 2 et 9, et tout autre indicatif 9 chiffres au moins en tout : un montant comme `+10 000 000` reste. Un numéro national ou en `+33` ou `+44` s'arrête à sa longueur normale : `24 ans`, `3e année` ou `2024` écrits à sa suite restent. Les dates et les périodes restent.
- Les liens, retirés du texte et listés à part, 20 au plus : les adresses `http`, `https` et `www.`, celles de GitHub, GitLab, LinkedIn, Behance, Dribbble et `*.github.io` écrites sans protocole, et les liens cliquables du PDF, dont l'adresse visible est retirée aussi. Les autres noms de domaine, comme `Node.js`, restent dans le texte. Une adresse qui porte des identifiants n'est pas listée.
- Les caractères de contrôle et invisibles sont supprimés, et une suite de plus de 30 signes combinants est coupée à 30.

**Coordonnées coupées à la ligne.** Une colonne étroite coupe une adresse ou un numéro, qui est alors reconstitué avant d'être retiré.

- Les liens cliquables passent en premier : leur adresse visible (adresse web, adresse `mailto:`, numéro `tel:` comparé sur les chiffres) est retrouvée même coupée entre deux caractères quelconques. Un lien cliquable coupé est donc listé une seule fois, en entier. Un numéro `tel:` en `+33`, `+44` ou `+1` est aussi cherché sous sa forme nationale, l'indicatif remplacé par un `0` facultatif (sans `0` pour `+1`).
- Un e-mail peut être coupé après un trait d'union qui suit une lettre ou un chiffre, juste avant ou après `@`, et dans le domaine tant qu'il n'a pas de point ou juste après un point. La suite du domaine commence par une minuscule ou un chiffre. Après un autre point que le premier du domaine, elle ne doit pas être une adresse avec un chemin et, quand le domaine est déjà complet (`.com.`, `.fr.`…), seul un code de pays de deux lettres seul sur sa ligne est accepté. Un point avant le `@` suivi d'un retour à la ligne termine une phrase. Une ligne qui commence par `@` ne complète ni un numéro, ni un mot seul qui commence par une majuscule, et elle ne complète un mot que si son domaine finit par une terminaison courante (`.com`, `.net`, `.org`, `.edu`, `.info`, `.fr`, `.be`, `.ch`, `.uk`, `.eu`) : `@marie.photo` reste un pseudo. Une fin coupée au milieu du mot est complétée quand la ligne suivante ne contient que les une à trois minuscules qui manquent à `com`, `net`, `org`, `edu` ou `info` (`.co` puis `m`).
- Un numéro peut être coupé une seule fois, à un séparateur, quand la ligne suivante ne contient que des chiffres et des séparateurs, sans année. Il compte alors 9 chiffres après `+33` ou `0033`, 10 après `+44` ou `0044` (le `(0)` non compté), 10 après `+1`, 10 pour un numéro national (11 pour un britannique) et 9 à 15 en tout avec un autre indicatif. Un numéro complet sur sa ligne n'absorbe jamais la suivante : avec un autre indicatif que 33, 44 ou 1, 9 chiffres suffisent à le dire complet. Le retour à la ligne compte comme séparateur d'un numéro national quand la première ligne en porte au moins 4 chiffres (`07700` puis `900456`) ; aucune des deux moitiés ne doit se lire comme une date ou une année. Un montant rond (`250 000`, `+50 000 000`) n'est jamais le début d'un numéro.
- Un lien peut être coupé 3 fois, la suite tenant seule sur sa ligne, sans espace : après `-` ou `_` si elle commence par une minuscule ou un chiffre ; quand elle commence par `/` ; après `/` seulement quand l'adresse attend encore un nom (`github.com/`, `linkedin.com/in/`) et que la suite commence par une minuscule ou un chiffre sans être une période (`2019-2023`). Le nom d'hôte d'une adresse `http`, `https`, `www.` ou `*.github.io` peut aussi être coupé après un trait d'union. Un autre lien, un e-mail ou un numéro n'est pas pris pour une suite, et une adresse égale à celle d'un lien cliquable est complète : elle n'absorbe jamais la ligne suivante.

Quand une règle hésite, la ligne du CV est gardée, même si un morceau de coordonnée reste dans le texte.

Une coupure au milieu d'un mot sans aucun de ces repères (`word-break: break-all`) n'est pas reconnue quand l'adresse n'est pas un lien cliquable.

**Refus.**

| Cas | Statut | `code` |
|---|---|---|
| Fichier de plus de 5 Mo | 413 | `cv_too_large` |
| Plus de 10 pages | 400 | `cv_too_many_pages` |
| Plus de 40 000 caractères | 400 | `cv_too_much_text` |
| Fichier scanné, abîmé, demandant un mot de passe pour être ouvert, sans assez de texte, ou dont la lecture dépasse le temps ou la mémoire permis | 400 | `unreadable_cv` |
| 5 lectures déjà en attente | 503 | — |

Chaque refus 400 ou 413 porte `field: "file"`. Un PDF chiffré avec le seul mot de passe propriétaire, qui s'ouvre sans rien saisir, est lu.

**Lecture isolée.** Le PDF est analysé, et les coordonnées en sont extraites, dans un fil d'exécution à part, un seul à la fois, qui ne reçoit aucune variable d'environnement et ne fait aucune requête réseau. Il est arrêté au-delà de 10 secondes, de 128 Mo de mémoire pour ses objets ou de 128 Mo pour les données décompressées ; le journal ne note alors que la raison, temps ou mémoire. Une panne du lecteur lui-même donne une erreur 500, suivie comme les autres.

**Texte caché.** Un texte trop petit pour être lu (moins d'environ 2 points sur une page A4) ou placé hors de la page est écarté. Le texte blanc est gardé : beaucoup de CV en écrivent sur une colonne de couleur, et le fond n'est pas connu sans dessiner la page. Le texte en mode de rendu invisible est gardé aussi, c'est celui d'un scan passé par la reconnaissance de caractères. Tout ce qui lit ce texte doit donc le traiter comme une donnée non fiable.

### Proposition du modèle

À partir du texte d'un CV et des liens que le serveur y a trouvés, il obtient une proposition au format du portfolio et la consommation de l'appel.

**Configuration.** `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_TOKEN` et `CLOUDFLARE_AI_MODEL`, les trois ou aucune. Sans elles, la fonction est désactivée. Avec une partie seulement, ou un identifiant de compte ou un nom de modèle mal formé, le serveur refuse de démarrer.

**Envoi.** Le texte du CV est envoyé avec le prompt à Cloudflare Workers AI, en un appel, à une température de 0,2, et la réponse est lue en flux.

| Borne | Valeur |
|---|---|
| `max_tokens` | 8 000 |
| Durée de l'appel, réponse comprise | 120 secondes |
| Flux reçu | 8 Mio |
| Ligne du flux | 64 Ki caractères |
| Texte de la réponse | 100 000 caractères |

**Proposition.** `{profile: {headline, bio, about, location}, links, path, skills, projects, toReview}`, sans nom affiché ni e-mail de contact. Les textes et les listes suivent les règles de l'[API du portfolio](#api-du-portfolio) et de l'[API des projets](#api-des-projets), avec 20 projets au plus.
- Une valeur trop longue est écartée, jamais coupée, et le mot « null » écrit à la place d'une valeur est retiré.
- Un lien, une démo ou un dépôt absent des liens du CV est rejeté.
- Le modèle ne reçoit pas la liste des liens : ceux qu'il ne propose pas, et qui ne sont ni la démo ni le dépôt d'un projet, sont ajoutés par le serveur après les siens, LinkedIn puis GitHub d'abord, avec leur site pour libellé, dans la limite des 10 liens du portfolio.
- Une étape sans type ou sans titre, une compétence sans catégorie ou sans nom et un projet sans nom sont écartés.
- Une étape sans lieu est gardée avec `place: null`, à compléter. Une date impossible vaut `null`, comme une date de fin antérieure à la date de début.

**`toReview`** liste, par leur chemin (`path.0.place`, `profile.bio.fr`, `skills.3.name`, `projects.0.stack.1`), les valeurs que l'étudiant doit relire. Le serveur le calcule seul, celui du modèle est ignoré :
- un titre ou un lieu d'étape, un nom de compétence ou de projet, une technologie ou le lieu du profil absents du CV ;
- chaque lien ajouté par le serveur (`links.2.url`) ;
- une année absente du CV, dans une date ou dans un texte traduit ;
- un lieu d'étape manquant, ou une date écartée ;
- `next`, quand le CV dit chercher quelque chose et qu'aucune étape « objectif » n'est proposée.

Un nom écrit quelque part dans le CV n'est pas marqué, même si le modèle le range au mauvais endroit ou le tire d'une consigne glissée dans le CV.

**Neurones.** La consommation est celle que Cloudflare annonce. Sans elle, elle est calculée avec les jetons annoncés, ou estimée à un jeton pour 3 caractères envoyés et reçus, au prix du modèle par million de jetons : 9 091 en entrée et 27 273 en sortie pour `@cf/google/gemma-4-26b-a4b-it`, 127 273 et 606 061, les plus hauts tarifs de Cloudflare au 30 décembre 2026, pour tout autre modèle. Un appel refusé par Cloudflare ne consomme rien.

**Erreurs.** Fonction désactivée : 404 avec `code: "cv_imports_disabled"`. Cloudflare répond 429 dans deux cas, que le corps de sa réponse distingue, lu sur 16 Ki octets au plus : à court de capacité (code 3040), la réponse est 503 avec `cv_analysis_unavailable` ; allocation gratuite du jour épuisée (code 3036), comme tout autre 429, corps illisible compris, 503 avec `cv_import_quota_reached`. Toute autre panne, réponse inutilisable comprise, donne 503 avec `cv_analysis_unavailable`.

### Appliquer une proposition

`POST /api/cv-imports/apply` écrit dans le portfolio ce que l'étudiant a retenu de la proposition en attente. Le navigateur n'envoie que des choix : le contenu vient de la proposition gardée par le serveur. Comme les routes de la [version d'avant](#version-davant), elle répond même quand l'import est désactivé, sans appel à Cloudflare, et demande un portfolio (404 sinon).

| Champ | Contenu |
|---|---|
| `proposalExpiresAt` | obligatoire : le `expiresAt` reçu avec la proposition, qui lie les choix à la proposition que l'étudiant a lue |
| `replace` | les sections à remplacer, parmi `profile`, `path` et `skills` ; une section absente de la liste est gardée |
| `links` | les positions dans `proposal.links`, à partir de 0, des liens à ajouter |
| `projects` | `{index, demoUrl?}` : les projets à ajouter ; `demoUrl`, saisie par l'étudiant, passe avant l'adresse proposée et suit la règle de l'[API des projets](#api-des-projets) |
| `places` | `{index, place}` : le lieu saisi par l'étudiant pour une étape, qui passe avant le lieu proposé |

- **Profil** : l'accroche, la bio, « à propos » et le lieu. Une valeur que la proposition laisse vide garde l'actuelle. Un texte traduit est remplacé en entier, sans fusion par langue. Quand l'accroche proposée n'a pas la langue par défaut du portfolio, le texte de l'autre langue y est copié ; de même pour les titres d'étape. Le nom affiché, l'e-mail de contact, la disponibilité, la photo, le pseudo, l'état et l'apparence ne changent jamais.
- **Parcours** : toutes les étapes sont supprimées, puis celles de la proposition ajoutées dans l'ordre. Une étape sans lieu, ni proposé ni saisi, donne 400 avec `field: "path.<index>.place"`.
- **Compétences** : remplacées de la même façon. Quand la base tient deux compétences proposées pour identiques (`œ` et `oe`), seule la première est gardée.
- **Liens** : ajoutés après les actuels, jamais remplacés. Une adresse déjà présente est ignorée. Au-delà de 10 liens, 400 avec `field: "links"`.
- **Projets** : ajoutés en dernier, avec la source `link` ; aucun projet existant n'est modifié ni supprimé. Un projet sans adresse, ni proposée ni saisie, n'est pas créé : 400 avec `field: "projects.<index>.demoUrl"`. La limite de l'offre s'applique (409), et une adresse de page déjà prise reçoit le suffixe des autres créations.

| Cas | Réponse |
|---|---|
| Proposition absente, expirée, ou dont l'`expiresAt` n'est pas `proposalExpiresAt` | 404, `code: "cv_proposal_not_found"` |
| Ni section, ni lien, ni projet choisi | 400 |
| Position absente de la proposition, ou projet ou lieu donné deux fois | 400, `field` : `links`, `projects` ou `places` |
| Section choisie que la proposition laisse entièrement vide : un import n'efface jamais une section | 400, `field: "replace"` |

Tout s'écrit en une transaction : un refus ne change rien. Un succès consomme la proposition, qu'un second envoi ne trouve plus (404) : des projets ne sont pas ajoutés deux fois. La limite d'un import par heure reste comptée depuis le dernier appel.

### Version d'avant

Un import appliqué garde, pendant 7 jours ou jusqu'au suivant, l'ancien contenu de ce qu'il a touché, une version par compte : le profil (les quatre champs), le parcours et les compétences quand ils sont remplacés, les liens quand au moins un est choisi. Le serveur note aussi les projets ajoutés, et une empreinte de chaque section et de chaque projet tels que l'import les laisse.

`GET /api/cv-imports/previous-version` répond `{previousVersion}` : `null`, ou `{appliedAt, expiresAt, modified}`. `modified` dit qu'un contenu qu'un retour en arrière ferait perdre a changé depuis l'import : une section touchée, ou un projet ajouté qu'il retirerait. Un projet ajouté puis supprimé ne compte pas.

`POST /api/cv-imports/previous-version/restore` revient en arrière, en une transaction. Sans version valable, 404 avec `code: "cv_previous_version_not_found"`. Quand le contenu a changé et que `discardChanges` n'est pas `true`, 409 avec `code: "cv_imported_content_changed"`, et rien ne change. Sinon, 204 :

- chaque section gardée est remise telle quelle, valeurs et ordre, à une exception près : quand l'accroche ou un titre d'étape n'a pas de texte dans la langue par défaut actuelle du portfolio, celui de l'autre langue y est copié, comme à l'application ; les sections que l'import n'avait pas touchées gardent les modifications faites depuis ;
- les projets ajoutés par l'import sont retirés, sauf ceux qui ont reçu depuis une vignette ou des fichiers, gardés en entier ; aucun fichier du stockage n'est touché ;
- la version est effacée.

Une version expirée compte comme absente ; la purge horaire des imports l'efface. Elle figure dans l'[export du compte](#api-du-compte) et disparaît avec lui.

## CV en PDF

Le serveur sait produire, à partir du profil, du parcours, des compétences et des projets d'un portfolio, un CV en PDF au format A4, en français ou en anglais, que les logiciels de tri de candidatures (ATS) lisent dans l'ordre. [Ses routes](#réglages-et-téléchargement) le servent : `CvGeneratorService.generate` reçoit le portfolio, son contenu, les projets à montrer, la langue, un titre facultatif (à défaut, l'accroche) et un téléphone facultatif (le portfolio n'en a pas), avec un style facultatif. Sans lui, le style est celui du modèle du portfolio ([`cv.json` et thème](#style-du-cv)) ; un style passé explicitement le remplace. Les textes absents dans la langue demandée viennent de la langue par défaut du portfolio.

**Contenu**, dans cet ordre :
1. Le nom, puis le titre.
2. Les coordonnées, dans le corps de la page : une ligne `e-mail | téléphone | lieu`, puis une ligne par lien (`LinkedIn`, `GitHub`, `Site web`, dans cet ordre puis selon l'ordre enregistré), puis l'adresse du portfolio s'il est publié. Seuls les liens `https` de ces trois types sont repris : les liens « autre » sont laissés de côté. Les adresses sont écrites en clair et cliquables.
3. La disponibilité, sans titre, quand une recherche est renseignée : « Recherche un stage de 3 mois à partir de mars 2027 », ou « …, disponible immédiatement » sans date ou quand elle est passée.
4. **Profil** : la présentation courte.
5. **Expérience professionnelle**, puis **Formation** : titre, `lieu | dates`, description, technologies. Les étapes en cours d'abord, puis de la fin la plus récente à la plus ancienne ; les étapes sans date en dernier. Les étapes « à venir » n'y figurent pas.
6. **Projets** : les projets publiés reçus, dans l'ordre reçu, avec nom, description, technologies et une seule adresse : la démo, sinon la page du projet quand il se joue sur un portfolio publié qui montre ses projets, sinon le dépôt.
7. **Compétences** : une ligne par catégorie, en toutes lettres.

Les titres de section sont ceux-là (en anglais : *Profile*, *Work experience*, *Education*, *Projects*, *Skills*) et une section vide n'apparaît pas. Les dates ont un seul format : `09/2024 – 06/2025`, `09/2025 – Aujourd'hui` (*Present*) pour une étape en cours, `À partir de 09/2027` (*From*) pour une étape qui n'a pas commencé.

**Mise en page.** Une seule colonne, sans tableau, zone de texte, image, icône, en-tête, pied de page ni numéro de page. Les lignes ne se coupent qu'aux espaces ; seul un mot trop long pour la ligne est coupé, sans trait d'union ajouté. La coupure ne dépend ni du modèle, ni de sa police, ni de ses tailles : le mot est mesuré dans la plus large des cinq polices, à la plus grande taille de son rôle, et chaque morceau garde sa propre fin de ligne, même quand le style en ferait tenir davantage. Un titre de section, comme le titre et la ligne `lieu | dates` d'une étape, reste avec la ligne qui le suit.

**Une page, deux au maximum.** Le contenu gardé est choisi sans tenir compte du modèle, avec une mise en page de référence : la disposition et les tailles par défaut, et les polices choisies par l'étudiant, sinon Inter. Avec un style explicite, la référence est ce style. Le serveur essaie, sur une page puis sur deux, dans cet ordre : les espacements normaux, les espacements serrés, puis la taille compacte. Si le contenu dépasse encore, il réduit en taille compacte et s'arrête dès que tout tient :
1. Les descriptions des étapes et des projets sont coupées à 600, puis 300, puis 150 caractères, à la fin d'un mot, avec `…`. Au-delà de 8 paragraphes, la présentation et chaque description voient les suivants réunis en un seul.
2. Le dernier élément de la section la plus haute, parmi celles qui en ont plusieurs, est retiré, un à la fois (la plus ancienne étape, le dernier projet, la dernière catégorie).
3. Puis les sections d'un seul élément sont retirées ; une catégorie de compétences seule perd d'abord ses dernières compétences.

Le nom, le titre, les coordonnées, la disponibilité et la présentation ne sont jamais retirés. Rien n'est retiré en silence : avec le PDF, le service rend le nombre de pages et, dans `omissions`, le nombre de descriptions raccourcies, d'expériences, de formations, de projets, de catégories et de compétences retirés, que ce soit pour tenir en deux pages ou parce qu'il n'en reste rien une fois ôtés les caractères que la police ne peut pas écrire, et les caractères remplacés ou retirés (50 au plus).

Ce contenu est ensuite mis en page dans le style du modèle : sur une page, puis sur deux, en essayant ses espacements du plus large au plus serré (`airy` : aéré, normal, serré, compact ; `normal` : normal, serré, compact ; `dense` : serré, compact). Si rien ne tient, les tailles et les écarts compacts sont réduits par pas de 3 % jusqu'à tenir en deux pages, ou dans le nombre de pages de la référence quand elle en dépasse deux. Tous les modèles écrivent donc le même texte, dans le même ordre, mots coupés compris.

**Polices et caractères.** Les cinq polices réglables des modèles existent en `.ttf` statiques, latin et latin étendu réunis, dans `platform/cv-fonts/` (400 et 700 ; DM Mono n'a que la 400, qui sert aussi aux titres). Elles n'ont pas de table de substitution : ni ligature ni remplacement contextuel, pour qu'un caractère reste un glyphe. Ce qui est écrit ne dépend pas de la police choisie : deux polices de secours, Inter puis Familjen Grotesk, à la même graisse, en décident. Un caractère qu'aucune n'a est réduit à sa lettre de base, sinon retiré, et signalé ; chaque caractère est dessiné dans la police choisie quand elle l'a, sinon dans une police de secours, sur la même ligne de base. Quand un glyphe sert à plusieurs caractères, un seul est écrit ; un trait d'union insécable ou une ligature collée deviennent les caractères ordinaires. Un nom dont il ne reste rien est remplacé par le pseudo.

**PDF.** Balisé (`Document`, `Sect`, `H1`, `H2`, `H3`, `P`, `Link` relié à son annotation), filets et autres décorations des titres marqués comme décoratifs et dessinés avant leur texte, langue `fr-FR` ou `en-GB`, titre `CV – <nom>` et auteur, polices intégrées avec leur table Unicode. Aucune conformité PDF/UA ou PDF/A n'est annoncée.

**Génération.** Dans un thread séparé, une à la fois : 5 au plus attendent, au-delà la réponse est 503. Un thread est arrêté après 15 secondes ou au-delà de 256 Mio de tas.

### Réglages et téléchargement

Les routes exigent une session (401) et portent toujours sur le portfolio du compte : aucune n'accepte d'identifiant de portfolio. Sans portfolio, 404. Un brouillon, un portfolio publié et un portfolio suspendu y ont droit.

| Route | Réponse |
|---|---|
| `GET /api/portfolio/cv` | 200, les réglages |
| `PUT /api/portfolio/cv` avec tous les réglages | 200, les réglages enregistrés |
| `GET /api/portfolio/cv/pdf?lang=fr` ou `?lang=en` | 200, le PDF |

**Réglages.** Le corps est strict, ses trois champs sont obligatoires et remplacent tout ce qui était enregistré.

| Champ | Contenu | Sans réglage |
|---|---|---|
| `title` | `{fr, en}` avec au moins une des deux clés, 160 caractères au plus par langue ; une langue vide, `null` ou absente est effacée | `{"fr": null, "en": null}` : l'accroche sert de titre |
| `phone` | 30 caractères au plus, ou `null`. Les caractères invisibles sont retirés et les espaces réduites à une seule ; il reste des chiffres, des espaces et `+ ( ) . - /`, `+` seulement au début (après une parenthèse ouvrante au besoin), avec 6 à 15 chiffres. Vide, il vaut `null` | `null` : aucun téléphone |
| `projects` | `null` (choix automatique), ou les `publicId` de 6 projets publiés au plus, sans doublon, dans l'ordre du CV ; `[]` : aucun projet | `null` |

**Projets.** Le choix automatique prend les projets publiés, ceux mis en avant d'abord, puis dans leur ordre, 4 au maximum. Un choix manuel garde son ordre. Un projet masqué, supprimé, inconnu ou d'un autre compte est refusé à l'enregistrement, avec la même réponse. Masqué ou supprimé ensuite, il est ignoré, sans revenir au choix automatique, et la lecture des réglages ne le rend plus ; republié avant que les réglages soient remplacés, il revient.

**Refus.** 400 avec `field` (`title`, `phone`, `projects`, le nom d'un champ inconnu ou `lang`), et rien n'est enregistré. `lang` absent, répété ou différent de `fr` et `en` est refusé. La génération est limitée par compte (429, voir [Sécurité](#sécurité)) et répond 503 quand trop de CV attendent.

**Réponse du PDF.** `Content-Type: application/pdf`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store` et `Content-Disposition: inline; filename="cv-prenom-nom.pdf"` : le nom affiché en minuscules et sans accent, les autres caractères devenus des traits d'union, ou le pseudo quand il n'en reste rien. Le navigateur peut l'ouvrir, et un lien de téléchargement l'enregistre sous ce nom. `X-Cv-Omissions` donne en JSON, sur une ligne, les nombres d'`omissions` (`experiences`, `educations`, `projects`, `skillCategories`, `skills`, `shortenedDescriptions`) et `characters`, le nombre de caractères remplacés ou retirés, jamais les caractères. Le PDF est fabriqué à chaque demande et n'est pas stocké.

## Aperçu privé

`POST /api/portfolio/preview` montre le portfolio du compte, publié ou non, tel qu'il serait une fois publié. La route exige une session (401) et l'en-tête `Origin` (403). Le corps est facultatif et strict :

| Champ | Contenu |
|---|---|
| `template` | slug d'un modèle au choix, comme à la création ; le modèle actuel est toujours accepté |
| `config` | réglages complets (`portfolio-config.schema.json`), qui remplacent ceux enregistrés, sans fusion |

La réponse est 201 avec `{url, expiresAt}` : l'adresse `<SITE_ORIGIN>/_preview/<jeton>` et sa date de fin, au format ISO 8601. Un champ inconnu, un modèle indisponible (`template`) ou des réglages invalides (`config`) reçoivent 400, et aucun aperçu n'est créé. Un compte sans portfolio, ou dont le portfolio est suspendu, reçoit 404. Rien n'est écrit en base. Au-delà de la limite d'aperçus du compte (voir [Sécurité](#sécurité)), la route répond 429.

L'aperçu a les mêmes pages que le portfolio public, sous `/_preview/<jeton>` au lieu de `/<pseudo>`, dans les deux langues. `?template=` y est toujours ignoré. Il a aussi la pleine page de chaque projet jouable, pour essayer celle d'un brouillon, sans « Copier le lien », « Signaler » ni vue comptée. Il suit le contenu enregistré au moment de chaque visite ; seuls le modèle et les réglages envoyés sont figés. Les projets masqués restent masqués. Les adresses canoniques, `hreflang`, `og:url` et `og:image` restent les adresses publiques.

Images du brouillon : `/_preview/<jeton>/assets/avatar` et `/_preview/<jeton>/assets/projects/<publicId>/image`. Chaque projet jouable est servi sous un identifiant temporaire, au format d'un `public_id`, propre à l'aperçu. Sa sauvegarde reste en mémoire et celle de la version publique n'est ni lue ni modifiée. Les adresses publiques d'un brouillon répondent toujours 404.

Les achievements sont inactifs : la page des achievements garde son contenu et son style, sans balise `pl-achievements` ni script du moteur, et rien n'est enregistré dans le navigateur.

## API des projets

Toutes ces routes exigent une session, sinon 401. Le portfolio est toujours celui de la session, et un compte qui n'en a pas reçoit 404. Un projet est désigné par son `publicId`, tiré au hasard par le serveur : un identifiant mal formé, inconnu ou appartenant à un autre compte donne la même 404.

| Route | Réponse |
|---|---|
| `GET /api/portfolio/projects` | tous ses projets, masqués compris, dans l'ordre d'affichage |
| `GET /api/portfolio/projects/quota` | `{maxProjects, maxBundleBytes, maxStorageBytes, usedStorageBytes}` : la limite de projets de l'offre du compte (`null` si elle est illimitée), la taille maximale d'une archive, le stockage permis et le stockage utilisé, projets masqués compris, en octets |
| `GET /api/portfolio/projects/<publicId>` | un projet |
| `POST /api/portfolio/projects` | 201 et le projet, placé à la fin |
| `PATCH /api/portfolio/projects/<publicId>` | le projet modifié |
| `PUT /api/portfolio/projects/order` avec `{projects: [<publicId>, …]}` | la liste dans le nouvel ordre |
| `DELETE /api/portfolio/projects/<publicId>` | 204 |
| `GET /api/portfolio/projects/<publicId>/image` | l'image de la [vignette](#vignette), ou 404 sans vignette |
| `PUT /api/portfolio/projects/<publicId>/image` avec un formulaire `multipart` d'un seul fichier `file` | 200 et `{imageVersion}` |
| `DELETE /api/portfolio/projects/<publicId>/image` | 204, même sans vignette |
| `POST /api/portfolio/projects/bundle` (formulaire) | 201 et `{project, warnings, ignored}` : un projet jouable créé à partir d'un ZIP |
| `PUT /api/portfolio/projects/<publicId>/bundle` (formulaire) | 200 et `{project, warnings, ignored}` : les fichiers jouables ajoutés ou remplacés |
| `POST /api/portfolio/projects/bundle/github` avec `{project, repositoryId, folder}` | 201 et `{project, warnings, ignored}` : un projet jouable créé à partir d'un [dossier d'un dépôt](#dossier-dun-dépôt) |
| `PUT /api/portfolio/projects/<publicId>/bundle/github` avec `{repositoryId, folder}` | 200 et `{project, warnings, ignored}` : les fichiers jouables ajoutés ou remplacés depuis un dépôt |
| `GET /api/portfolio/projects/github/<repositoryId>/folders` | `{folders, truncated}` : les dossiers du dépôt qu'on peut mettre en ligne |
| `DELETE /api/portfolio/projects/<publicId>/bundle` | 204 : les fichiers jouables retirés |
| `GET /api/portfolio/projects/github` | `{repositories, truncated}` : les dépôts publics du compte GitHub lié ([import](#import-github)) |
| `POST /api/portfolio/projects/github` avec `{repositories: [<id>, …]}` | `{results}` : un projet créé par dépôt importé ([import](#import-github)) |

Un projet contient `publicId`, `slug`, `name`, `description`, `type`, `source`, `stack`, `contributors`, `repoUrl`, `demoUrl`, `url` (adresse de sa page), `playable` (il a des fichiers jouables), `imageVersion` (change avec la [vignette](#vignette), `null` sans vignette ; sa clé de stockage n'est jamais donnée), `published`, `featured`, `createdAt` et `updatedAt`.

| Champ | Règle |
|---|---|
| `source` | obligatoire sur `POST /api/portfolio/projects`, `link` seul ; `static` pour un projet créé à partir d'un ZIP ; `github` pour un dépôt importé ; ne change qu'au retrait des fichiers d'un projet `static` |
| `name` | obligatoire à la création ; 1 à 120 caractères, pas seulement des espaces, sans caractère de contrôle |
| `demoUrl` | adresse ; obligatoire à la création d'un projet `link`, facultative avec un ZIP |
| `repoUrl` | adresse, ou `null` |
| `slug` | 1 à 60 caractères parmi `a-z`, `0-9` et `-`, sans trait d'union au début ni à la fin ; une majuscule est refusée |
| `description` | `{fr, en}`, 5 000 caractères par langue, retours à la ligne permis ; `{}` par défaut |
| `type` | `game`, `webapp`, `tool` ou `null` (défaut) |
| `stack` | 20 éléments de 1 à 40 caractères au plus, mêmes caractères que `name` |
| `contributors` | 20 éléments de 1 à 80 caractères au plus, mêmes caractères que `name` |
| `published`, `featured` | booléens ; `true` et `false` par défaut |

Les espaces autour de `name` et des éléments de `stack` et `contributors` sont retirés. Une adresse compte 500 caractères au plus, commence par `https://`, ne contient ni espace ni antislash, et n'a ni identifiant ni mot de passe.

`PATCH` accepte les champs ci-dessus sauf `source`, au moins un ; un champ fourni remplace l'ancien en entier. `null` efface une adresse, sauf `demoUrl` d'un projet `link` et `repoUrl` d'un projet `github`.

**Slug.** S'il n'est pas fourni, il vient du nom : minuscules, sans accents, `œ`, `æ`, `ß`, `ø`, `đ` et `ł` transcrits, tout le reste remplacé par des traits d'union. Un nom sans lettre latine ni chiffre donne `project-` suivi des 8 premiers caractères du `publicId`. Il est unique dans le portfolio ; renommer un projet ne le change pas.

**Ordre.** La liste contient chacun des projets du compte, une fois. Sinon la réponse est 400 (`projects`), la même dans tous les cas, et l'ordre ne change pas.

**Limite de l'offre.** Elle est lue dans `plans.max_projects` (`NULL` = illimité) et compte aussi les projets masqués. Des ajouts simultanés ne peuvent pas la dépasser.

**Projet masqué.** Sa page, son image et ses fichiers répondent 404 dès la requête suivante : l'image est servie avec `Cache-Control: no-cache`.

**Suppression.** La ligne est supprimée, puis les fichiers du projet sur le S3, vignette comprise. Si le stockage est en panne, la réponse reste 204 et l'échec est journalisé.

### Vignette

L'image d'un projet, montrée dans les listes, sur sa page et sur son [image de partage](#images-de-partage).

**Fichier accepté.** Comme pour l'[avatar](#avatar) : mêmes formats reconnus au contenu, mêmes limites de poids, de pixels et de temps, mêmes refus, SVG compris.

**Image enregistrée.** WebP en sRGB de 1600 pixels au plus sur son plus grand côté : proportions gardées, jamais recadrée ni agrandie, orientation EXIF appliquée, transparence gardée, première image seulement d'une animation, aucune métadonnée. Les modèles la recadrent dans leurs listes. Elle ne compte pas dans le quota de stockage.

**Remplacement, charge et pannes.** Comme pour l'avatar : la nouvelle image va sous une nouvelle clé, le projet bascule dessus, puis l'ancienne est effacée ; en cas de panne, l'ancienne reste. Un envoi ou un retrait de vignette à la fois par compte, sinon 409 (`upload_in_progress`).

**Visibilité et cache.** `GET /api/portfolio/projects/<publicId>/image` la donne au propriétaire, projet masqué et portfolio en brouillon compris, avec `Cache-Control: no-store`. L'adresse publique ne répond que pour un projet publié d'un portfolio publié. L'aperçu la montre pour un brouillon, mais pas celle d'un projet masqué. Son adresse dans les pages porte `?v=<imageVersion>`, qui change à chaque remplacement, comme la version de l'image de partage.

Erreurs : 400 (`file`) formulaire ou image refusés ; 404 projet inconnu, mal formé ou d'un autre compte, compte sans portfolio, ou `GET` sans vignette ; 409 envoi déjà en cours ; 413 (`file`) trop lourd ou trop de pixels ; 429 limite d'envoi d'images du compte atteinte, partagée avec l'avatar (voir [Sécurité](#sécurité)) ; 500 stockage ou base en panne ; 503 trop d'images en attente.

### Import GitHub

**Compte.** Les dépôts sont ceux du compte GitHub lié à la session, retrouvé par son identifiant numérique, même après un changement de pseudo. Aucune des deux routes n'accepte de pseudo. Sans compte GitHub lié : 409 `No GitHub account linked`.

**Liste.** Les dépôts publics dont le compte est propriétaire, le plus récemment poussé d'abord, 500 au plus (5 pages de 100) ; `truncated` vaut `true` s'il y en a d'autres. Chacun a `id` (nombre), `name`, `description` et `language` (texte ou `null`), `url`, `fork`, `pushedAt` (date ISO ou `null`) et `imported`, calculé à chaque requête à partir des projets du compte. La liste de GitHub est gardée 5 minutes en mémoire (200 comptes au plus), une seule demande à la fois par compte, et un échec n'est jamais gardé.

**Import.** `repositories` contient 1 à 30 identifiants, entiers de 1 à 9 007 199 254 740 991, sans doublon ; tout autre champ est refusé (400). Les dépôts sont traités l'un après l'autre, dans l'ordre envoyé, et chacun est relu auprès de GitHub. La réponse est `{results, error?}`, avec pour chaque dépôt `{id, status: 201, project}` ou `{id, status, error}`. Elle vaut 201 dès qu'un projet est créé ; sinon son statut et son `error` sont ceux du premier résultat.

| `status` | `error` |
|---|---|
| 404 | `Repository not found` : privé, supprimé, bloqué ou d'un autre propriétaire, sans distinction |
| 409 | `Repository already imported` : un dépôt ne donne qu'un projet par portfolio, même avec des demandes simultanées |
| 409 | `Project limit reached` : même limite et même verrou que l'ajout d'un projet |
| 503 | `GitHub rate limit reached, try again later`, `GitHub took too long to answer` ou `GitHub is unavailable` |

Après un 503 ou la limite de projets, les dépôts restants ne sont pas tentés et reçoivent la même erreur. Chaque projet est créé en une transaction : aucun n'est créé à moitié.

**Projet créé.** `source` vaut `github`, `repoUrl` est l'adresse du dépôt, `stack` ses langages (le plus utilisé d'abord), `type` `null`, `contributors` vide, `published` `true` et `featured` `false`. La description va sous la langue par défaut du portfolio ; absente ou blanche, elle reste `{}`. Les textes de GitHub sont coupés aux longueurs du tableau ci-dessus, les caractères de contrôle remplacés par des espaces (les retours à la ligne restent permis dans la description) et échappés à l'affichage comme les autres. L'adresse de démo du dépôt devient `demoUrl` seulement si elle respecte la règle des adresses ; sinon `demoUrl` vaut `null`. Si le slug tiré du nom est pris, les 8 premiers caractères du `publicId` lui sont ajoutés.

**GitHub.** Les requêtes partent du serveur avec les identifiants de l'application OAuth (`GITHUB_CLIENT_ID` et `GITHUB_CLIENT_SECRET`). Une requête est abandonnée après 10 secondes, la liste après 30 secondes et un import après 45 secondes, sans nouvel essai. Un 403 de GitHub est une limite de débit si ses en-têtes (`x-ratelimit-remaining` à 0, `retry-after`) ou son message le disent. Sinon il vaut `Repository not found` seulement quand GitHub déclare le dépôt bloqué ; tout autre 403, même illisible, est une panne (503). Après une limite de débit de GitHub, le serveur ne l'appelle plus pour les dépôts avant le délai qu'il indique (`retry-after`, ou la remise à zéro du quota quand celui-ci est épuisé ; 60 secondes à défaut, 1 heure au plus) et répond aussitôt 503.

### Dossier d'un dépôt

**Accès.** Seul un dépôt public dont le compte GitHub lié est propriétaire est accepté, relu auprès de GitHub à chaque requête ; sinon 404 `Repository not found`, y compris pour un identifiant mal formé. Sans compte GitHub lié : 409 `No GitHub account linked`.

**Dossiers.** Les dossiers de la branche par défaut qui contiennent un `index.html`, `''` pour la racine : `docs`, `dist`, `build`, `public` et la racine d'abord, puis les moins profonds, puis par ordre alphabétique. Les dossiers cachés, `node_modules` et les chemins de plus de 255 caractères sont écartés. 100 au plus ; `truncated` vaut `true` au-delà, ou si GitHub n'a pas tout listé. Un dépôt vide n'en a aucun.

**Publication.** `folder` a 255 caractères au plus et `project` suit les règles du formulaire ; tout autre champ est refusé (400). L'archive de tout le dépôt est téléchargée depuis `https://codeload.github.com`, seul autre hôte GitHub appelé avec l'API : l'adresse est construite par le serveur, sans identifiants et sans suivre de redirection, en 60 secondes au plus ; le téléchargement s'arrête si le client s'en va. L'archive entière compte pour la limite `plans.max_bundle_bytes`, même si le dossier est petit. Seuls les fichiers du dossier sont lus : les fichiers cachés sont ignorés, ceux d'un [type non accepté](#sécurité) aussi et sont listés dans `ignored` (100 au plus, toujours vide pour un ZIP). Les autres contrôles, les quotas et la règle d'un envoi à la fois sont ceux d'un ZIP, et un échec laisse la version actuelle en ligne. Un projet créé ainsi est `static` et, sans `repoUrl`, reçoit l'adresse du dépôt ; un remplacement ne change ni la source ni les adresses.

### Fichiers jouables

**Formulaire.** `multipart/form-data`, avec une partie fichier `file`, l'archive ZIP (voir [ZIP](#sécurité)). Son nom et son type MIME annoncés sont ignorés. À la création, une partie texte `project` l'accompagne : un objet JSON de 64 Kio au plus, avec les champs et les règles du tableau ci-dessus sauf `source`, `name` obligatoire. Toute autre partie est refusée. `PUT` n'accepte que `file`.

`warnings` est la liste `[{file, url}]` des adresses externes trouvées dans les fichiers : elles seront bloquées à l'exécution.

**Source.** Un projet créé à partir d'un ZIP est `static`. Ajouter ou remplacer les fichiers d'un projet `link` ou `github` ne change pas sa source.

**Retrait.** Un projet `static` avec une `demoUrl` devient `link`. Sans `demoUrl`, il n'aurait plus rien à montrer : le retrait est refusé (409) avec une explication. Retirer les fichiers d'un projet qui n'en a pas répond 204.

**Quotas.** `plans.max_bundle_bytes` limite l'archive et sa taille décompressée. `plans.max_storage_bytes` limite la somme des tailles décompressées des projets du portfolio, masqués compris ; les images ne comptent pas. Un remplacement compte la nouvelle taille à la place de l'ancienne. Une archive trop grande est refusée pendant la réception, sans attendre la fin de l'envoi ; au-delà de la limite, le corps entier a 128 Kio de marge pour le reste du formulaire.

**Un envoi à la fois** par compte et par processus serveur : un second reçoit 409 tant que le premier n'est pas terminé. La place est tenue en mémoire, donc plusieurs processus ne la partagent pas. Un client qui s'en va pendant la réception libère la place. S'il s'en va pendant la vérification des fichiers, avant l'enregistrement, rien n'est mis en ligne : les fichiers déjà écrits sont effacés, aucun projet n'est créé et l'ancienne version reste.

**Délais.** Chaque appel au stockage d'un envoi est abandonné après 60 secondes sans réponse : la place est libérée, l'ancienne version reste, et un fichier qui arriverait ensuite est effacé. Pendant la réception, 60 secondes sans rien recevoir coupent la connexion et libèrent la place ; un envoi lent mais régulier peut durer jusqu'à une heure. Cette heure est aussi la limite du serveur HTTP (`requestTimeout`) pour recevoir n'importe quelle requête, car Node ne la règle pas par route. Un envoi commencé depuis plus d'une heure est abandonné (503), avant d'écrire le fichier suivant au stockage ou au moment de l'enregistrer : ses fichiers sont effacés avant que le nettoyage périodique ne puisse les prendre pour des restes.

**Remplacement.** Les nouveaux fichiers vont sous une nouvelle clé, le projet bascule dessus en base, puis les anciens sont effacés. Une requête qui arrive pendant cette bascule reçoit la nouvelle version, jamais une 404. En cas de refus ou de panne, l'ancienne version reste jouable, et sa taille inchangée. Si la base ne confirme pas l'enregistrement, les nouveaux fichiers sont gardés : le nettoyage périodique effacera ceux qui ne servent pas.

**Nettoyage périodique.** Il efface du S3, sous `portfolios/`, les fichiers qu'aucune ligne ne désigne : ceux des portfolios supprimés, et les avatars, images et dossiers de fichiers jouables remplacés. Il passe 10 minutes après le démarrage, puis toutes les 6 heures, un seul à la fois par base, 10 000 fichiers au plus par passage. Il ne touche ni aux fichiers de moins de 24 heures, ni à un fichier de nom inconnu d'un portfolio existant. Il ne supprime rien si le stockage contient un portfolio que la base n'a jamais créé, et s'arrête à la première erreur de la base ou du stockage, un appel au stockage sans réponse après 60 secondes compris.

**Preuve que le bucket est celui de la base.** La base porte une identité tirée au hasard (table `storage_identity`) ; le bucket porte la même dans l'objet `cleanup/database-identity`, hors de `portfolios/`, que rien ne sert et que le nettoyage n'efface jamais. Le nettoyage ne supprime que si les deux sont égales. Si elles diffèrent, ou si l'objet est mal formé ou illisible, il ne supprime rien et le journalise. Si l'objet est absent, il ne supprime rien à ce passage, et la base ne revendique le bucket (elle y écrit son identité) que si elle désigne au moins un dossier de fichiers jouables, que chacun de ceux qu'elle désigne a son `index.html` dans la liste complète du bucket, et qu'elle désigne chaque objet de cette liste sous `portfolios/`, quels que soient son âge et son nom. Sinon elle journalise le nombre d'objets qu'elle ne désigne pas, sans leurs clés. Un envoi en cours ne fait que reporter la revendication à un passage suivant. Un bucket vide ne prouve rien. L'identité est relue à chaque passage : après deux revendications simultanées, une seule base peut supprimer.

**Revendication manuelle.** Un bucket légitime qui contient déjà des restes n'est jamais revendiqué seul. Après avoir vérifié qu'aucune autre base ne s'en sert, l'opérateur écrit la valeur de `storage_identity.identity` dans l'objet `cleanup/database-identity` : les 64 caractères seuls, sans saut de ligne. Le passage suivant efface les restes de plus de 24 heures. Après avoir recréé une base en gardant son bucket, supprimer d'abord l'ancien objet ; écrire la nouvelle identité fait effacer les anciens fichiers que la nouvelle base ne désigne pas.

**Ce que le code ne peut pas vérifier.** Une base qui se met à écrire dans un bucket déjà revendiqué par une autre : la propriétaire ne désigne pas ses fichiers et peut les effacer après 24 heures. Une base copiée garde son identité : branchée sur le bucket de l'original, chacune peut effacer ce que l'autre y ajoute. Dans les deux cas, donner à chaque base son propre bucket.

Une erreur a le corps `{error}`, avec `field` quand un champ est en cause :
- 400 : champ inconnu, absent, trop long, de mauvais type ou de valeur refusée ; ordre incomplet ou étranger (`projects`) ; formulaire absent, incomplet ou mal formé ; archive refusée (`file`).
- 404 : projet introuvable ; compte sans portfolio.
- 409 : limite de projets atteinte, stockage plein, envoi déjà en cours, ou retrait des seuls fichiers d'un projet (sans `field`) ; slug déjà utilisé, choisi ou tiré du nom (`slug`).
- 413 : archive, ou fichiers décompressés, au-delà de la limite de l'offre (`file`).
- 429 : limite d'envoi de projets du compte atteinte (voir [Sécurité](#sécurité)).
- 503 : envoi commencé depuis plus d'une heure.

Les refus d'un envoi ajoutent `code`, que le dashboard traduit, et `file` quand un nom de l'archive est en cause (200 caractères au plus) :

| `code` | Statut | `file` |
|---|---|---|
| `invalid_archive` | 400 | |
| `missing_index` | 400 | le dossier unique qui contient tout, s'il y en a un |
| `too_many_files` | 400 | |
| `forbidden_file_type`, `hidden_file`, `unsafe_path`, `path_too_long`, `symbolic_link`, `encrypted_file`, `duplicate_path`, `path_conflict` | 400 | le nom en cause |
| `archive_too_large`, `extracted_too_large` | 413 | |
| `storage_limit_reached`, `upload_in_progress` | 409 | |
| `upload_expired` | 503 | |

La limite de projets (409) n'a ni `field` ni `code`. `upload_in_progress` vaut aussi pour l'[avatar](#avatar) et la [vignette](#vignette).

## API du compte

Les deux routes exigent une session, sinon 401, et portent toujours sur le compte de la session : aucune n'accepte d'identifiant.

| Route | Réponse |
|---|---|
| `GET /api/account/export` | 200, un ZIP envoyé en flux, nommé `export-AAAA-MM-JJ.zip`, sans `Content-Length` |
| `DELETE /api/account` avec `{confirmation}` | 204 : le compte et ses fichiers sont effacés, les cookies de session aussi |

**Archive**, dans cet ordre :
- `data.json`, indenté : `exportedAt` ; `account` (`email`, `plan`, `role`, `createdAt`, `termsAcceptedAt` (`null` s'il n'a jamais été enregistré), `signInMethods` : `provider`, `providerUserId`, `login`) ; `feedback` (les [messages de retour](#messages-de-retour) du compte, du plus ancien au plus récent : `page`, `message`, `browser`, `system`, `createdAt`, `resolvedAt`, sans identifiant ; `[]` sans message) ; `previousVersion`, la [version d'avant](#version-davant) un import de CV : `null` sans version valable, sinon `appliedAt`, `expiresAt`, `content` (l'ancien contenu des sections touchées : `profile`, `links`, `pathSteps`, `skills`) et `addedProjects` (les `publicId` des projets ajoutés par l'import) ; `portfolio`, `null` sans portfolio, sinon le profil, `template` (slug), `config`, `firstPublishedAt`, `linkCopiedAt` (première copie du lien, ou `null`), `links`, `pathSteps`, `skills` et `projects`, non publiés compris, et `cvSettings`, les [réglages du CV](#réglages-et-téléchargement) tels qu'enregistrés (`title`, `phone`, `projects`), ou `null` sans réglage. `avatar`, `image` et `files` donnent un chemin dans l'archive, ou `null`.
- `images/avatar.<ext>` et `images/projects/<publicId>.<ext>`.
- `projects/<publicId>/…` : les fichiers des projets jouables.
- `missing-files.json`, seulement si un fichier manque dans le stockage : la liste des chemins attendus dans l'archive. Un projet jouable sans aucun fichier y figure comme `projects/<publicId>/`.

L'archive ne contient ni clé de stockage, ni identifiant numérique interne. Les signalements, qui peuvent contenir les données d'autres personnes, et les statistiques de vues ne sont pas exportés.

Un seul export à la fois par compte : un second reçoit 409. Une panne avant le début de l'envoi répond par une erreur ; pendant l'envoi, la connexion est coupée et le téléchargement échoue : une archive tronquée n'est jamais terminée comme si elle était complète. Le stockage a 60 secondes pour répondre à chaque demande (liste de fichiers, ouverture d'un fichier), au-delà c'est une panne. Pendant l'envoi, une connexion inactive pendant 60 secondes est coupée ; un téléchargement qui avance n'a pas de durée maximale. Un client qui s'en va libère l'export du compte, même avant le début de l'envoi.

**Suppression** : les [messages de retour](#messages-de-retour) du compte sont effacés avec lui ; les [signalements](#signalements) du portfolio restent, sans lien avec lui. `confirmation` est le pseudo exact, ou l'e-mail du compte s'il n'a pas de portfolio, casse comprise. Sinon 400 avec `field: "confirmation"`, et rien n'est effacé. Un champ absent, vide, de plus de 254 caractères ou inconnu reçoit 400 aussi. Comme toute écriture, la route exige l'en-tête `Origin` (403).

## Messages de retour

Un compte connecté peut envoyer un message à l'éditeur, par exemple pour dire ce qui le bloque.

| Route | Réponse |
|---|---|
| `POST /api/feedback` avec `{message, page, browser?, system?}` | 204, sans corps : le message est enregistré, lié au compte de la session |

Tout compte peut envoyer, sans portfolio ou suspendu compris. L'auteur est toujours le compte de la session : le corps n'en désigne aucun. Sans session, 401 ; sans l'`Origin` de l'application, 403. Au-delà de 10 messages par heure et par compte, 429 (voir les limites de débit de la section [Sécurité](#sécurité)) ; une requête refusée pour son contenu compte aussi.

- `message` : obligatoire, 1 000 caractères au plus, comptés avant le retrait des espaces du début et de la fin, et pas seulement des espaces. Le texte est enregistré sans ces espaces.
- `page` : obligatoire, le chemin de la page du dashboard concernée, 200 caractères au plus. Il commence par un seul `/`, n'est ni `/api` ni sous `/api`, et ne contient ni espace, ni `?`, ni `#`, ni antislash, ni caractère de contrôle. Tout chemin de cette forme est accepté, celui de la page 404 du dashboard compris.
- `browser` : facultatif, `Chrome`, `Edge`, `Firefox`, `Opera`, `Safari` ou `Samsung Internet`, suivi ou non d'une espace et de la version principale (`Firefox 142`).
- `system` : facultatif, `Android`, `ChromeOS`, `iOS`, `iPadOS`, `Linux`, `macOS` ou `Windows`.

Le dashboard déduit ces deux valeurs de l'identification du navigateur, qui n'est ni envoyée ni enregistrée avec le message. Un navigateur ou un système non reconnu n'est pas envoyé et reste `null`. Les navigateurs construits sur Chrome peuvent apparaître comme `Chrome`.

Une autre valeur, un champ absent ou un champ inconnu donne 400 avec `field`, et rien n'est enregistré.

**Dans le dashboard.** Le bouton « Envoyer un retour » est dans la navigation de toutes les pages affichées avec une session, création du portfolio comprise ; il ne recouvre aucun contenu. Il ouvre une boîte de dialogue qui montre tout ce qui part avec le message et que les administrateurs verront : la page concernée, sans ses paramètres, le navigateur et le système quand ils sont reconnus, le pseudo du portfolio s'il y en a un et l'e-mail du compte. Un message vide ou de plus de 1 000 caractères est signalé avant l'envoi, avec la limite affichée. Un refus du serveur, limite de débit comprise, et une panne s'affichent dans le formulaire, qui garde le texte pour le renvoyer. Un double clic n'envoie qu'un message. Après l'envoi, une confirmation remplace le formulaire, qui est vide à la réouverture ; fermer sans envoyer garde le brouillon, d'une page à l'autre. La boîte s'utilise au clavier et rend le focus au bouton à sa fermeture.

## API d'administration

Ces routes sont réservées aux comptes de rôle `admin`, relu en base à chaque requête : un rôle donné ou retiré s'applique à la requête suivante. Sans session, avec une session invalide ou avec un compte normal, chacune répond 404 avec le même statut et le même corps qu'une route inconnue de `/api` (`{error: "Cannot <méthode> <adresse>"}`), avant toute validation. Une écriture sans en-tête `Origin` valide reçoit d'abord le 403 commun à toute l'API, avant ce 404, et la limite de débit s'applique comme ailleurs. Les réponses aux administrateurs portent `Cache-Control: no-store`. Aucune route ne change un rôle.

**Premier administrateur.** Il est nommé par une commande sur le serveur, jamais par une route : `pnpm --filter backend admin:grant <e-mail>` en développement, `node dist/database/run-grant-admin.js <e-mail>` dans l'image de production. Le compte doit déjà exister. La commande affiche son identifiant, pas l'e-mail ; un compte déjà administrateur n'est pas modifié (code de sortie 0) ; sans e-mail ou avec un e-mail inconnu, elle échoue (code 1) sans rien changer.

| Route | Réponse |
|---|---|
| `GET /api/admin/reports?status=…&page=…` | 200 et `{items, total, page, pageSize}` |
| `POST /api/admin/reports/:id/resolve` avec `{outcome}` | 200 et le signalement |
| `PUT /api/admin/portfolios/:id/suspension` avec `{reason}` | 200 et `{id, username, status, suspensionReason}` |
| `DELETE /api/admin/portfolios/:id/suspension` | 200 et le même corps |
| `GET /api/admin/milestones` | 200 et les totaux des [étapes](#étapes) |
| `GET /api/admin/ai-usage` | 200 et `{usage}`, la [consommation de l'IA](#consommation-de-lia) du jour |
| `GET /api/admin/feedback?status=…&page=…` | 200 et `{items, total, page, pageSize}` |
| `POST /api/admin/feedback/:id/resolve` | 200 et le [message de retour](#retours) |

### Signalements

**Liste.** `status` vaut `open`, `actioned` ou `dismissed` ; sans lui, tous les signalements. `page` est un entier à partir de 1 (1 par défaut). Il y a 20 signalements par page, du plus récent au plus ancien. Une autre valeur ou un paramètre inconnu donne 400 avec `field`.

| Champ d'un signalement | Contenu |
|---|---|
| `id` | identifiant du signalement |
| `reason` | `phishing`, `malware`, `impersonation`, `illegal` ou `other` |
| `message` | texte du signalement, ou `null` |
| `reporterEmail` | adresse laissée par le signaleur, ou `null` ; montrée aux seuls administrateurs. Champ absent quand le signalement vise le portfolio de l'administrateur connecté, ou un de ses projets |
| `status` | `open`, `actioned` ou `dismissed` |
| `createdAt`, `resolvedAt` | dates ISO 8601 ; `resolvedAt` vaut `null` tant que le signalement est ouvert |
| `portfolio` | `{id, username, status, deleted}` |
| `project` | `null` si le signalement ne vise pas un projet, sinon `{id, slug, title, deleted}` |
| `targetReports` | nombre de signalements enregistrés sur la même cible, ou `null` si elle est supprimée |

`username`, `slug` et `title` sont les copies gardées dans le signalement, telles qu'au moment où il a été fait. Un portfolio supprimé a `deleted: true`, et `id` et `status` à `null` ; un projet supprimé a `deleted: true` et `id` à `null`.

`targetReports` compte les signalements de tous les états, celui-ci compris. La cible est le couple portfolio et projet : un signalement du portfolio entier, sans projet, est compté à part de ceux de ses projets. Quand le portfolio ou le projet signalé est supprimé, il vaut `null` : son pseudo ou son adresse a pu être repris, rien n'est compté.

**Classement.** `outcome` vaut `actioned` ou `dismissed`. Le premier classement est définitif : classer à nouveau répond 200 avec le signalement inchangé, issue et date comprises. Un identifiant inconnu ou mal formé donne 404. Classer un signalement ne suspend rien.

**Conservation.** Supprimer un portfolio, un projet ou un compte ne supprime pas ses signalements : ils restent listés et peuvent être classés, la cible indiquée comme supprimée. Un signalement classé est effacé, avec l'e-mail du signaleur, 30 jours après son traitement par une tâche qui passe 10 minutes après le démarrage, puis toutes les 24 heures, et qui peut être relancée sans risque. Un signalement ouvert n'est jamais effacé automatiquement.

### Suspension

**Suspendre.** `reason` est obligatoire : 1 à 500 caractères, comptés avant le retrait des espaces, et pas seulement des espaces. Un champ inconnu est refusé (400 avec `field`). Dès la requête suivante, les pages, les images (images de partage comprises), les aperçus et les projets jouables du portfolio répondent 404, et les aperçus du propriétaire sont supprimés. Suspendre à nouveau avec le même motif ne change rien ; avec un autre motif, il remplace l'ancien. Un administrateur ne peut pas suspendre son propre portfolio : 403 avec `{error: "You cannot suspend your own portfolio"}`. Un identifiant de portfolio inconnu ou mal formé donne 404.

Le propriétaire se connecte toujours, voit le motif (`suspensionReason`), peut exporter ses données, supprimer son compte et modifier son contenu, mais il ne peut ni publier ni créer d'aperçu.

**Lever.** Le portfolio repasse en brouillon, sans motif : le propriétaire le republie lui-même. La date de première publication ne change pas, et un portfolio publié sans date n'en reçoit jamais. Lever un portfolio qui n'est pas suspendu ne change rien et donne son état actuel : un portfolio publié le reste.

**Journal.** Chaque suspension ou levée qui change quelque chose écrit une ligne dans le journal du serveur : l'action, l'identifiant de l'administrateur, celui du portfolio, la date et le motif (celui qui est levé, pour une levée), sans e-mail. Aucun e-mail n'est envoyé.

### Étapes

Les totaux des étapes de la bêta, calculés au même instant, sans identifiant, pseudo ni e-mail.

| Champ | Contenu |
|---|---|
| `accounts` | « Inscription » : tous les comptes, administrateurs compris |
| `published` | « Première publication » : les comptes qui ont publié au moins une fois (date de première publication, portfolio publié sans date ou portfolio en ligne) |
| `publishedUndated` | ceux d'entre eux qui n'ont pas de date de première publication |
| `medianSecondsToPublish` | délai médian, en secondes, de l'inscription à la première publication, sur les seuls comptes datés ; `null` s'il n'y en a aucun |
| `linkCopied` | « Lien partagé » : les comptes qui ont cliqué sur « Copier mon lien » |
| `medianSecondsToLinkCopy` | délai médian, en secondes, de l'inscription à ce clic ; `null` s'il n'y en a aucun |

L'inscription est datée par la création du compte, la première publication par la [date](#apparence-et-publication) déjà enregistrée, sans seconde copie ; seule la date du lien copié est propre aux étapes. Un compte publié sans date est compté, mais jamais dans le délai, et aucune date n'est inventée. Les médianes sont arrondies à la seconde et un délai négatif vaut 0. Sans aucun compte, les nombres valent 0 et les médianes `null`. Un compte supprimé n'est plus compté. Aucune donnée sur les visiteurs, aucun cookie ni outil de mesure externe.

### Consommation de l'IA

Ce que l'[import de CV](#import-de-cv) a consommé pendant le jour UTC en cours. `usage` vaut `null` quand l'import n'est pas configuré, sinon :

| Champ | Contenu |
|---|---|
| `imports` | appels au modèle comptés ce jour-là par ce serveur, échecs compris |
| `maxImports` | 100, la limite d'imports par jour |
| `neurons` | neurones de ces appels, arrondis à l'unité ; ceux d'un appel en échec peuvent être estimés |
| `maxNeurons` | 10 000, l'allocation quotidienne gratuite de Cloudflare pour tout le compte |

Les chiffres repartent de zéro à 00:00 UTC. Ils viennent des totaux du jour, sans identifiant de compte : supprimer un compte ne les fait pas baisser. Les autres usages du même compte Cloudflare ne sont pas vus.

### Retours

**Liste.** Les [messages de retour](#messages-de-retour). `status` vaut `open` (à traiter) ou `resolved` (traité) ; sans lui, tous les messages. `page` est un entier à partir de 1 (1 par défaut). Il y a 20 messages par page, du plus récent au plus ancien. Une autre valeur ou un paramètre inconnu donne 400 avec `field`.

| Champ d'un message | Contenu |
|---|---|
| `id` | identifiant du message |
| `page` | chemin de la page du dashboard concernée |
| `message` | texte du message |
| `browser`, `system` | navigateur et système avec lesquels le message a été envoyé, ou `null` |
| `status` | `open` ou `resolved` |
| `createdAt`, `resolvedAt` | dates ISO 8601 ; `resolvedAt` vaut `null` tant que le message est à traiter |
| `author` | `{username, email}` : le pseudo du portfolio de l'auteur, ou `null` sans portfolio, et l'e-mail de son compte |

**Traitement.** `POST /api/admin/feedback/:id/resolve`, sans corps, marque le message traité. Le refaire répond 200 avec le message inchangé, date comprise. Un identifiant inconnu ou mal formé donne 404 avec `{error: "Feedback message not found"}`.

## Modèles

```
templates/signature/
  theme.json        nom, couleurs claires et sombres, polices, mode par défaut
  layout.liquid     <head>, menu, pied de page
  home.liquid  about.liquid  projects.liquid  project.liquid  contact.liquid
  achievements.liquid   facultatif : page des achievements
  cv.json           facultatif : style du CV en PDF
  style.css
  assets/           polices et images du modèle
```

Un modèle contient du HTML, du CSS et des variables. **Jamais de JavaScript**, de gestionnaire `onclick`, d'attribut `style`, ni de ressource externe.

Les parties interactives sont des composants de la plateforme, avec leur script et un rendu correct sans JavaScript :

```liquid
{% render 'platform/project-player', project: project %}
{% render 'platform/terminal', projects: projects %}
{% render 'platform/hero-effect', name: 'painterly-landscape' %}
{% render 'platform/achievements-progress', achievements: achievements %}
{% render 'platform/achievements-list', achievements: achievements %}
```

Les deux derniers ne servent qu'à la page des achievements. Un modèle qui fournit `achievements.liquid` les affiche tous les deux ; sinon la plateforme affiche sa page par défaut dans le `layout.liquid` du modèle.

Les couleurs et polices sont des variables CSS communes à tous les modèles : `--bg`, `--surface`, `--ink`, `--muted`, `--accent`, `--font-display`, `--font-text`. La plateforme les écrit à partir de `theme.json`, puis des réglages de `portfolios.config`, validés par `portfolio-config.schema.json`. Le schéma n'accepte que des couleurs `#rrggbb` en minuscules et des valeurs prises dans des listes fermées : aucun réglage ne peut sortir de ce bloc de variables.

Un modèle peut aussi ajuster `--pl-radius` (arrondi des composants) et `--pl-gutter` (marge latérale de la page des achievements par défaut, `1.25rem` sinon ; `0` si le modèle a déjà ses marges).

### Contrat : les variables d'un modèle

Tout modèle reçoit exactement ces données, déjà traduites dans la langue affichée. Un modèle ne lit jamais une entité de la base.

| Variable | Contenu |
|---|---|
| `base_url` | préfixe de tous les liens internes : `/<pseudo>`, vide avec un domaine personnel, ou `/_preview/<jeton>` dans un aperçu |
| `username` | pseudo ; à utiliser pour l'afficher, jamais le déduire de `base_url` |
| `locale`, `locales` | langue affichée ; langues disponibles : `code`, `label`, `url`, `canonical_url`, `current` |
| `t` | textes de l'interface (« Voir mes projets »…) |
| `nav` | pages visibles : `key`, `label`, `url`, `current` |
| `page` | `key` (`home`, `about`, `projects`, `project`, `contact` ou `achievements`), `title`, `description`, `canonical_url`, `image_url`, `image_width`, `image_height`, `image_alt` ([image de partage](#images-de-partage)) |
| `profile` | `name`, `headline`, `bio`, `about`, `avatar_url`, `location`, `email` |
| `availability` | `null`, ou `looking_for`, `label`, `type_label`, `from`, `from_label`, `duration_months`, `duration_label` |
| `links` | `kind`, `label`, `url`, `display_url`, `icon` |
| `path_steps` | `kind`, `kind_label`, `title`, `place`, `started_on`, `ended_on`, `period`, `description`, `stack` |
| `skills` | groupes : `category`, `items` |
| `projects` | `slug`, `url`, `name`, `description`, `type`, `type_label`, `stack`, `image_url`, `featured`, `source`, `playable`, `created_on`, `date_label`, `short_date_label`, `image_alt` (texte alternatif de la vignette, toujours renseigné, dans la langue de la page) ; liste vide si la page `projects` est masquée |
| `project` | page projet : les champs ci-dessus, plus `player_url`, `play_url` (l'adresse de la pleine page, `null` sans fichiers), `player_title`, `repo_url`, `demo_url`, `contributors` (`name`, `url` ou `null`) |
| `achievements` | `null`, sauf sur la page des achievements : `total` et `items` (`key`, `emoji`, `name`, `hint`), sans Cheater |
| `report` | `null` dans un aperçu privé, sinon `url` (la page de [signalement](#signaler), avec le pseudo, le projet sur une page projet et la langue affichée) et `label` |
| `product` | jamais `null` : `name` (le nom du produit, de la configuration), `url` (l'accueil du produit sur `SITE_ORIGIN`, avec `?lang=` pour la langue affichée) et `label` (« Portfolio créé avec… », traduit) ; aussi dans un aperçu |

`player_url` ne sert qu'au lecteur : un modèle n'en fait pas un lien, car cette adresse ouverte directement renvoie vers la pleine page du projet. Le lien vers la pleine page est `play_url`, que `platform/project-player` affiche déjà.

Un texte facultatif absent vaut `null`, jamais une chaîne vide. Les adresses de `nav`, `locales` et `projects` gardent déjà la langue : un modèle les reprend telles quelles, sans les reconstruire à partir de `base_url`.

Filtres propres à la plateforme : `asset_url` (fichier du modèle), `paragraphs` (découpe un texte en paragraphes), `tech_icon` (nom d'icône d'une technologie, ou `null`). `{% render 'platform/head', page: page, locales: locales %}` écrit le contenu commun du `<head>`, y compris les variables de couleurs et `style.css`, et précharge le fichier latin des polices du titre et du texte. `{% render 'platform/icon', name: 'mail' %}` affiche une icône.

Chaque `layout.liquid` affiche exactement une fois, dans son pied de page, `{% render 'platform/report-link', report: report %}` : un lien discret, atteignable au clavier, ou rien dans un aperçu.

Chaque `layout.liquid` affiche aussi exactement une fois, dans son pied de page, `{% render 'platform/product-link', product: product %}` : le lien vers le produit. `t.made_with` reste dans le contrat.

Chaque `layout.liquid` marque son élément de copyright avec l'attribut `data-pl-copyright`, exactement une fois. La plateforme s'en sert pour les achievements ; le modèle n'écrit aucun script.

`{% render 'platform/head' %}` ajoute aussi, quand le portfolio a activé les achievements, leurs données et leur script, tirés de `platform.achievements` (voir ci-dessous). Un modèle n'a rien à faire de plus.

Changer ce contrat casse des modèles. Toute évolution ajoute un champ, sans en renommer ni en retirer.

### Style des succès

Un modèle donne son propre style à la notification et aux cartes des [achievements](#achievements-intégrés) depuis son `style.css`, chargé après `platform/achievements.css`. La plateforme écrit les mêmes éléments pour tous les modèles :

| Élément | Contenu |
|---|---|
| `.pl-toasts` | zone des notifications, fixe, en bas à droite |
| `.pl-toast` | une notification |
| `.pl-toast__flip` | porte les deux faces ; sans style par défaut |
| `.pl-toast__locked` | face verrouillée, masquée par défaut ; décorative (`aria-hidden`) |
| `.pl-toast__locked-emoji` | emoji de la face verrouillée |
| `.pl-toast__locked-label` | « Verrouillé » (`locked_label`) |
| `.pl-toast__unlocked` | face débloquée, qui dessine la boîte par défaut |
| `.pl-toast__emoji` | emoji, décoratif (`aria-hidden`) |
| `.pl-toast__label` | titre de la notification (`notification_label`) |
| `.pl-toast__name` | nom de l'achievement |
| `.pl-toast__text` | description |
| `.pl-toast__count` | compteur `débloqués / total` |
| `.pl-cards` | liste des cartes de la page des achievements |
| `.pl-card` | une carte verrouillée |
| `.pl-card.is-unlocked` | une carte débloquée |
| `.pl-card__emoji` | emoji de la carte, décoratif (`aria-hidden`) |
| `.pl-card__name` | nom |
| `.pl-card__text` | indice, puis description une fois débloquée |
| `.pl-card__state` | « Verrouillé » ou « Débloqué » |

Règles :

- Du CSS seulement, sans élément ni script propre à un modèle.
- Un modèle qui ne définit rien garde le style par défaut. La [page 404](#accueil-du-produit-et-page-404) a toujours le style par défaut.
- La notification reste 5 secondes : toute animation se termine avant.
- Sans animation, l'état au repos montre la face débloquée. Avec `prefers-reduced-motion: reduce`, la plateforme retire toutes les animations et transitions de la notification.
- Un modèle ne masque jamais le texte de `.pl-toast__unlocked`.

### Style du CV

`cv.json` décrit le style du [CV en PDF](#cv-en-pdf) du modèle. Il est validé par un schéma : les cinq clés sont obligatoires, aucune autre n'est acceptée et chaque valeur vient d'une liste fermée. Il ne contient ni couleur, ni police, ni taille.

| Clé | Valeurs | Effet |
|---|---|---|
| `name` | `left`, `center` | L'en-tête (nom, titre, coordonnées, disponibilité) est à gauche ou centré. Les sections restent à gauche. |
| `headings` | `plain`, `spaced`, `bar`, `tinted`, `boxed`, `underlined` | Titres de section : simples ; aux lettres espacées de 0,05 em ; précédés d'une barre verticale ; sur un bandeau clair aux coins arrondis ; encadrés d'un trait fin ; soulignés au début d'un trait court et épais. |
| `rules` | `none`, `thin`, `thick`, `dashed` | Filet sur toute la largeur sous chaque titre : aucun, fin, épais ou en tirets. |
| `density` | `airy`, `normal`, `dense` | Espacements de départ : aérés avec un nom plus grand, normaux ou serrés. Quand le contenu ne tient pas, les espacements plus serrés sont essayés avant la taille compacte. |
| `accent` | liste sans doublon, qui peut être vide, parmi `name`, `jobTitle`, `headings`, `entryTitles`, `links`, `rules` | Ce qui prend la couleur d'accent : le nom, le titre, les titres de section, les titres des étapes et des projets, les liens, les décorations des titres de section. |

Sans `cv.json`, le style est `{"name":"left","headings":"plain","rules":"thin","density":"normal","accent":[]}`. Un fichier invalide est refusé par les tests, et la génération échoue.

Les couleurs et les polices sont celles du thème du portfolio, réglages de l'étudiant compris. La palette est toujours la claire, sur fond blanc, même en mode sombre. Une couleur d'accent sous 4,5:1 sur le blanc est assombrie en gardant sa teinte ; une couleur `ink` sous 4,5:1 est remplacée par le noir par défaut. Sur un bandeau, le titre atteint aussi 4,5:1 sur le fond du bandeau. Hors accent, le texte est en `ink` et les décorations sont grises. Le style ne change ni le texte ni son ordre : pas de capitales forcées, de caractère ajouté, de texte blanc ni d'image.

### Accessibilité et performances

Tout modèle respecte ces règles, sur toutes ses pages :

- Un seul `h1` par page, puis des titres sans niveau sauté.
- Tout se fait au clavier et le focus reste visible. Un menu ouvert par-dessus la page ne laisse pas le focus passer derrière lui.
- Toute image a un attribut `alt`. L'image d'un projet montrée sur sa page reprend `image_alt` ; dans une liste, où le lien porte déjà le nom, `alt` reste vide.
- Les couleurs par défaut de `theme.json` atteignent le contraste AA (4,5:1) dans les deux palettes : `ink`, `muted` et `accent` sur `bg` et `surface`, et `bg` sur `accent`.
- `prefers-reduced-motion: reduce` arrête les animations et les transitions.
- Le contrat ne donne pas la taille des images : chaque `<img>` porte `width` et `height` (512 × 512 pour l'avatar, 640 × 400 pour l'image d'un projet), et le CSS réserve son cadre avant le chargement. Les images du premier écran ont `fetchpriority="high"`, les autres `loading="lazy"`.
- Aucun défilement horizontal à 390 px de large ni avec un zoom de 200 %, même avec de très longs mots.
- Un contenu presque vide ne laisse pas de bloc vide ; la page contact affiche `t.contact_empty` quand il n'y a ni e-mail ni lien.

## Achievements intégrés

Réglage `achievements` de `portfolios.config` : booléen facultatif, `false` s'il est absent. Les achievements, leurs déclencheurs et les cas impossibles sont décrits dans [achievements.md](achievements.md).

Quand il est activé, la page publique reçoit une balise `<meta name="pl-achievements">` et le script `platform/achievements.js` (jamais dans un [aperçu](#aperçu-privé)). La balise contient `platform.achievements` en JSON, échappé comme tout attribut ; la variable vaut `null` quand le réglage est désactivé, et la page ne charge alors rien. La pleine page d'un projet ne les a jamais : aucun achievement ne s'y déclenche et aucune notification ne couvre le projet.

| Champ | Contenu |
|---|---|
| `portfolio` | pseudo |
| `page` | `home`, `about`, `projects`, `project`, `contact`, `achievements` ou `not_found` |
| `project` | slug du projet affiché, ou `null` |
| `pages` | pages visibles |
| `projects` | slugs des projets publiés ; liste vide si la page `projects` est masquée |
| `first_name` | prénom à taper : premier mot du nom, en minuscules, sans accents, traits d'union ni apostrophes ; `null` s'il ne reste pas au moins deux caractères, tous dans `a-z0-9` |
| `notification_label` | titre de la notification, dans la langue de la page |
| `locked_label` | « Verrouillé », dans la langue de la page : montré par les modèles qui dessinent la carte verrouillée de la notification |
| `items` | achievements possibles sur ce portfolio, Cheater compris : `key`, `emoji`, `name`, `description`, dans la langue de la page. Les indices ne sont pas dans la balise : seules les cartes de la page cachée les portent |

Le script ne fait aucun appel au serveur et ne pose aucun cookie. La progression reste dans le navigateur du visiteur :

- `localStorage`, clé `pl-achievements:<pseudo>` : `{unlocked, pages, projects, days, visits}`. Une clé par portfolio, car ils partagent la même origine.
- `sessionStorage`, même clé : `{elapsed}`, les secondes passées pendant la visite en cours. Une visite est une session d'onglet.

Il échange deux évènements sur `window` :

- `portfolio:achievement`, émis une fois par achievement débloqué, avec `detail` : `key`, `emoji`, `name`, `description`, `unlocked`, `total`. Les deux compteurs n'incluent Cheater qu'une fois débloqué.
- `portfolio:cheater`, à déclencher à la main : efface la progression et ne laisse que Cheater.

**Notification.** `platform/achievement-toasts.js`, chargé avec le moteur, affiche chaque déblocage en bas à droite : une notification à la fois pendant 5 secondes, les autres attendent ; aucune dans les 3 premières secondes, ni tant que l'onglet est masqué. Elle ne bloque pas la page, ne prend jamais le focus, est annoncée par une zone `aria-live="polite"` et n'est pas animée avec `prefers-reduced-motion`. Un modèle peut changer son apparence en CSS (voir [Style des succès](#style-des-succès)). `portfolio:cheater` vide la file d'attente, sauf la notification de Cheater si elle attend encore.

**Page.** Les cartes verrouillées, écrites par le serveur, montrent l'emoji, le nom et l'indice, jamais la description : c'est ce qui s'affiche sans JavaScript. `platform/achievements-page.js` les met ensuite à jour depuis le `localStorage`, et ajoute la carte Cheater une fois débloquée. `platform/achievements.css`, lié seulement quand le réglage est activé et avant le `style.css` du modèle, donne à la notification et à la page leur [style par défaut](#style-des-succès).

**Lost Page.** La 404 d'une adresse située sous un portfolio publié, réglage activé, charge le script avec `page` à `not_found`, dans la langue de la [page 404](#accueil-du-produit-et-page-404). Un brouillon, un portfolio suspendu et un pseudo inconnu répondent exactement la même 404, sans script.

## Sécurité

Le produit héberge du contenu et du code d'inconnus. Ces règles ne sont pas négociables.

**Rendu Liquid**
- `outputEscape: 'escape'`, `ownPropertyOnly: true`, `strictFilters: true`, et des valeurs pour `parseLimit`, `renderLimit` et `memoryLimit`.
- Le filtre `raw` désactive l'échappement : un test échoue s'il apparaît dans `templates/`.
- `about` et les descriptions sont du texte simple avec retours à la ligne. Pas de Markdown ni de HTML avant la bêta.

**Portfolios** : une CSP stricte.
```
default-src 'none'; script-src 'self'; style-src 'self' 'nonce-…';
img-src 'self' <origine des médias>; font-src 'self'; connect-src 'self';
frame-src <origine exacte du projet affiché, sinon 'none'>; form-action 'none'; base-uri 'none';
frame-ancestors <origine de l'application>
```
Le nonce ne sert qu'au bloc de variables CSS écrit par la plateforme. Aucun cookie de session sur cette origine. Deux exceptions : l'accueil du produit porte `frame-src 'self'` et les pages de l'[exemple](#exemple-de-laccueil) qu'il affiche portent `frame-ancestors 'self'`.

**Aperçu privé** : un contenu non publié, montré à qui détient son adresse.
- Le jeton est tiré au hasard sur 256 bits. Il est valable 15 minutes à partir de sa création, sans prolongation, et gardé en mémoire : un redémarrage le fait disparaître.
- 5 aperçus par compte et 1 000 en tout : au-delà, le plus ancien est supprimé.
- Le portfolio est relu en base à chaque requête. Jeton mal formé, inconnu ou expiré, compte supprimé ou portfolio suspendu : la même 404, sans le jeton dans la page. Un aperçu d'un portfolio suspendu est supprimé et ne revient pas si la suspension est levée.
- Toutes les réponses sous `/_preview` portent `Cache-Control: no-store`, `Referrer-Policy: no-referrer` et `X-Robots-Tag: noindex, nofollow`, sauf le 400 d'une adresse mal encodée (`%` invalide), refusée avant d'atteindre l'aperçu et sans contenu privé. La CSP des pages est celle des pages publiques.
- Un identifiant temporaire de projet ne donne accès qu'aux fichiers de ce projet, tant que l'aperçu vit, et ne révèle pas le jeton. Pour lui seul, `frame-ancestors` ajoute l'origine de l'application à celle du site, avec `Cache-Control: no-store`. La politique des projets publiés ne change pas. Comme toute réponse de l'origine des projets, il porte `X-Robots-Tag: noindex, nofollow` (voir [Indexation](#indexation)).

**Connexion et session**
- Connexion par GitHub uniquement (`user:email`). `GET /api/auth/github?redirect=<chemin>` envoie vers GitHub avec un `state` à usage unique et PKCE (S256), gardés 10 minutes dans un cookie signé. L'adresse de retour de l'application OAuth est `<APP_ORIGIN>/api/auth/github/callback`.
- Le compte est retrouvé par l'identifiant numérique GitHub. À la première connexion, il est créé avec l'e-mail principal et vérifié. Un e-mail déjà pris est refusé, jamais rattaché automatiquement.
- L'inscription est ouverte à toute personne qui a un compte GitHub et une adresse e-mail vérifiée, sans code ni action d'un administrateur. La variable `REGISTRATION` vaut `open` (le défaut, quand elle est absente ou vide) ou `closed` ; avec toute autre valeur, le serveur refuse de démarrer. Inscriptions fermées, aucun compte n'est créé. Un compte existant se connecte toujours.
- Aucun jeton GitHub n'est conservé, journalisé ni renvoyé.
- Les dépôts publics sont lus avec les identifiants de l'application, côté serveur seulement : le secret n'est jamais journalisé ni renvoyé, et aucune adresse reçue de GitHub n'est appelée. Le seul autre hôte appelé est `codeload.github.com`, à une adresse construite par le serveur, pour l'archive d'un [dépôt](#dossier-dun-dépôt).
- Après connexion, la redirection ne mène qu'à une page du dashboard, sinon à `/`. Un échec renvoie vers `<APP_ORIGIN>/login?error=<code>` : `invalid_state`, `access_denied`, `invalid_code`, `github_unavailable`, `email_unverified`, `email_taken`, `registration_closed`, `rate_limited`, `server_error`.
- Cookies `httpOnly`, `SameSite=Lax`, chemin `/`, sans attribut `Domain` : `accessToken` (15 minutes), `refreshToken` (7 jours) et `oauthState` (10 minutes). En production, ou dès que `APP_ORIGIN` est en https, ils sont `Secure` et leur nom est préfixé par `__Host-` ; un cookie de même nom sans ce préfixe est ignoré : un sous-domaine ne peut pas imposer une session. Les cookies de session ne contiennent que l'identifiant du compte et son numéro de version de session.
- `GET /api/auth/me` décrit le compte (`id`, `email`, `role`, `plan`, `signInMethods` : `provider` et `login` de chaque connexion liée, sans l'identifiant numérique du fournisseur), `POST /api/auth/refresh` renouvelle l'accès, `POST /api/auth/logout` ferme toutes les sessions du compte, sur tous les appareils : le numéro `users.session_version` augmente et il est comparé à chaque requête, sans requête SQL en plus. Un jeton déjà révoqué, falsifié ou expiré ne ferme rien. Le compte est relu en base à chaque requête : supprimé, il reçoit 401 ; un changement de rôle s'applique aussitôt. Une panne de la base répond 500 : la session reste ouverte et les cookies sont gardés, à la déconnexion aussi, pour pouvoir réessayer.
- Limite connue : pas de rotation du jeton de rafraîchissement ni de détection de réutilisation. Un jeton volé sans déconnexion sert au plus 7 jours après la connexion, durée jamais prolongée.
- Toute requête d'écriture sur `/api` exige un en-tête `Origin` exactement égal à `APP_ORIGIN` : absent, `null` ou différent, y compris depuis un autre sous-domaine, elle reçoit 403. Aucune route `GET` ne modifie de données, sauf le retour de GitHub, protégé par `state`.
- Deux écritures sont publiques. `POST <SITE_ORIGIN>/_views/<pseudo>` exige un en-tête `Origin` exactement égal à `SITE_ORIGIN` : absent, `null` ou différent, elle reçoit 403 sans rien lire en base ni compter dans la [limite](#sécurité) des vues. Une requête venue d'un autre site ne compte donc pas. `POST /api/reports` suit la règle de `/api` et demande en plus un jeton Turnstile.
- **Turnstile** : le serveur envoie à Cloudflare la clé secrète et le jeton, sans l'adresse IP du visiteur, et attend 10 secondes au plus. Tout ce qui n'est pas un succès refuse le signalement (panne, réponse illisible, secret refusé compris) ; le journal ne garde que les codes d'erreur, jamais le jeton, le secret ni la saisie. En production, le serveur refuse de démarrer sans `TURNSTILE_SITE_KEY` et `TURNSTILE_SECRET_KEY`, ou avec une clé de test de Cloudflare ; ailleurs, deux clés vides valent les clés de test.
- Dashboard : `/login` et [`/report`](#signaler) sont les seules pages publiques ; `/`, `/profile`, `/path`, `/skills`, `/projects`, `/projects/import`, `/cv-import`, `/appearance`, `/account`, `/admin` et la page 404 du dashboard, affichée pour toute autre adresse, demandent une session.
- Dashboard : `/onboarding` (choix du pseudo, puis du modèle) demande une session. Sans portfolio, toute page du dashboard y mène, sauf la page du compte `/account` et, pour un administrateur, `/admin`, et la navigation ne propose que ces pages ; avec un portfolio, elle n'est plus accessible et mène à `/`. Au choix du pseudo, la case « J'ai au moins 15 ans et j'accepte les conditions d'utilisation », jamais précochée et suivie d'un lien vers les conditions, est obligatoire pour continuer.
- Page de connexion `/login` : elle dit que l'inscription est ouverte à tous et que la première connexion crée le compte, et qu'un compte GitHub est nécessaire, avec un lien pour en créer un. Après un refus parce que les inscriptions sont fermées, elle ne les annonce plus ouvertes.
- Sans session, une page du dashboard mène à `/login?redirect=<chemin>`, validé comme par le serveur ; `/login` y est en plus refusé, pour éviter une boucle. Après une déconnexion volontaire, l'adresse est `/login` seule.
- Sur un 401, le dashboard renouvelle l'accès une fois puis rejoue la requête. Si la session est finie, il revient à `/login?redirect=<chemin>` avec un message ; une panne pendant le renouvellement ne déconnecte pas. Pendant une déconnexion, aucun renouvellement n'est lancé.
- À chaque changement de page et au retour sur l'onglet, le dashboard revérifie le compte sans masquer la page ; une panne pendant cette vérification est ignorée.
- Page du compte : elle affiche l'e-mail, l'offre et le compte GitHub lié, permet de télécharger ses données (quantité reçue affichée, sans pourcentage ; après un échec, ou 70 secondes sans rien recevoir, nouvel essai) et de supprimer le compte. La suppression se fait dans une boîte de dialogue qui liste ce qui sera effacé, propose d'abord l'export et n'active le bouton que si la confirmation est exacte. Après la suppression, le dashboard revient à `/login` avec un message final, et le bouton « retour » ne montre aucune donnée.
- Page d'administration `/admin` (avec ou sans portfolio), « Administration » dans la navigation d'un compte de rôle `admin` seulement. Pour un compte normal, l'adresse affiche la page 404 du dashboard et aucune route d'administration n'est appelée ; ce n'est qu'un affichage, seul le [serveur](#api-dadministration) décide. Un accès expiré donne aussi 404 sur ces routes, et non 401 : à chaque 404, le dashboard vérifie le compte, ce qui renouvelle l'accès, et rejoue la requête une seule fois si le rôle est toujours `admin`. Si la vérification échoue, l'erreur est affichée et la saisie reste en place. Un rôle retiré pendant la session (vu à une vérification du compte) ramène au dashboard normal.
  - File : les signalements ouverts par défaut, filtrés par état (`?status=actioned`, `dismissed` ou `all`) et paginés (`&page=n`) dans l'adresse ; une valeur inconnue revient aux ouverts et à la page 1, changer de filtre aussi à la page 1, et une page vidée ou hors limites mène à la dernière qui existe. Chaque signalement montre son motif, sa date, sa cible, le nombre de signalements sur la même cible et l'état du portfolio ; son détail montre le message et, quand l'API la donne, l'adresse e-mail saisie.
  - Messages de retour : sous la file, les [messages](#retours) à traiter par défaut, filtrés (à traiter, traités, tous) et paginés sans que le filtre ni la page n'entrent dans l'adresse, qui reste celle de la file. Chaque message montre son auteur (le pseudo, sinon l'e-mail), l'e-mail, la date, la page concernée, le navigateur et le système quand ils sont connus, et le texte en entier. Le texte, la page, le pseudo et l'e-mail sont affichés comme du texte, isolés des caractères bidirectionnels, sans aucun lien. « Marquer comme traité » agit sans confirmation, met la liste à jour, y compris quand le message avait déjà été traité ailleurs, et se relance sans risque après une coupure réseau. Sans message, un état vide ; après un échec, un nouvel essai sans gêner la file.
  - Étapes : sous les messages de retour, le nombre de comptes à l'« Inscription », à la « Première publication » et au « Lien partagé » (l'écran indique qu'il s'agit d'un clic sur « Copier mon lien »), avec pour les deux dernières le délai médian depuis l'inscription, ou « Aucun délai à calculer ». Les comptes publiés sans date, absents du délai, sont signalés. Sans aucun compte, un état vide ; après un échec, un nouvel essai sans gêner la file.
  - Consommation de l'IA : sous les étapes, quand l'import de CV est configuré, « Imports aujourd'hui : n / 100 » et « n / 10 000 neurones », remis à zéro à 00:00 UTC ; la page dit que les chiffres ne comptent que les appels de ce serveur, échecs compris, et que les neurones d'un appel en échec peuvent être estimés. Sans import configuré, le bloc est absent ; après un échec, un nouvel essai sans gêner la file.
  - Contenu hostile : le message, l'e-mail, le titre et le pseudo sont affichés comme du texte, isolés des caractères bidirectionnels, sans aucun lien cliquable, et le navigateur ne doit pas en créer (`format-detection`). Les seuls liens sont construits à partir de `SITE_ORIGIN`, ouverts dans un nouvel onglet avec `rel="noopener noreferrer"`, et seulement quand le portfolio est publié.
  - Cible supprimée : un portfolio supprimé n'a ni lien, ni suspension, ni levée, car son pseudo a pu être repris ; un projet supprimé d'un portfolio existant n'a pas de lien. Le signalement se classe toujours.
  - Actions : « Classer sans suite » et « Marquer comme traité » agissent sans confirmation, et ne suspendent rien. La suspension se confirme avec le pseudo et un motif obligatoire, la levée avec le rappel du retour en brouillon. Après une action, la file est relue et un message donne le résultat, y compris quand le signalement avait déjà été traité ailleurs. Après une coupure réseau, l'action se relance sans double effet. La page s'utilise au clavier et sur un écran étroit.
- Page d'accueil `/` (avec un portfolio) : en brouillon, le guide, à côté de l'aperçu du site (au-dessus de lui sur un écran étroit).
  - Étapes : six, chacune menant à son écran et notée « Fait » ou « À faire » : Profil (`/profile`, fait quand l'accroche dans la langue par défaut n'est ni vide ni celle d'un nouveau portfolio, « Bienvenue sur mon portfolio » ; le nom, pseudo compris, n'est pas signalé), Parcours (`/path`, au moins une étape), Compétences (`/skills`, au moins une), Projets (`/projects`, au moins un projet publié), Apparence (`/appearance`, toujours faite : le modèle est choisi à l'inscription) et Publication (`/appearance`).
  - Une seule action est mise en avant, celle de la première étape à faire : un lien vers son écran ou, pour la publication, un bouton qui publie depuis l'accueil. Dès que l'accroche est personnelle, « Publier sans attendre » est aussi proposé ; le serveur accepte toujours de publier avec l'accroche par défaut. La page dit que seuls le nom et l'accroche sont obligatoires pour publier, et donne la future adresse. Pendant la publication, un message l'indique ; ce qui manque est listé avec un lien vers `/profile`. Le total des vues d'un portfolio déjà publié une fois reste affiché sous le guide.
  - Publié : le guide laisse la place à l'adresse, à « Copier mon lien » (le clic [note la première copie](#apparence-et-publication), sans l'attendre), à « Voir mon portfolio » dans un nouvel onglet et aux vues, à côté de l'aperçu. Tant qu'une étape reste à faire, la liste des six étapes reste affichée avant les vues, sous « Pour compléter votre portfolio » ; elle disparaît quand tout est fait.
  - Suspendu : l'état, le motif quand l'API le donne et les vues, sans aperçu ni action.
  - Vues : le total des [vues](#vues) des 30 derniers jours, en rappelant que les visites de l'étudiant sont comprises et que rien n'est enregistré sur les visiteurs. Sans vue, un portfolio publié invite à partager son adresse ; un brouillon et un portfolio suspendu disent pourquoi rien n'est compté, sous le total s'il y en a un.
  - La lecture des étapes et celle des vues ont chacune leur chargement et, après un échec, un nouvel essai sans bloquer le reste de la page.
  - Import de CV : quand l'import est [configuré](#import-de-cv), un brouillon et un portfolio publié proposent « Importer un CV ». Rien n'est envoyé avant d'avoir coché un accord, jamais coché d'avance, qui nomme Cloudflare Workers AI et le modèle configuré, ni pour un fichier vide, de plus de 5 Mo ou qui n'est pas un PDF. L'attente, jusqu'à une minute, est annoncée, le dialogue ne se ferme pas pendant l'envoi, qui s'annule, chaque échec a son message et le portfolio n'est pas modifié. L'envoi réussi mène à `/cv-import`. Une proposition en attente est signalée avec son échéance et un lien vers cette page ; avec la seule version d'avant, un lien y mène pour revenir en arrière ; l'un comme l'autre restent quand l'import est désactivé.
- Page de comparaison `/cv-import` (avec un portfolio), ouverte depuis l'accueil, sans entrée dans la navigation : elle relit la [proposition en attente](#import-de-cv), la [version d'avant](#version-davant) et le contenu actuel, sans renvoyer le CV. Elle avertit que les informations proposées peuvent être fausses, dit jusqu'à quand la proposition est gardée et marque « À relire » chaque valeur de `toReview`. Rien n'est choisi d'avance : le profil, le parcours et les compétences se gardent ou se remplacent, le contenu actuel à côté de la proposition (l'un sous l'autre sur un écran étroit) ; les liens et les projets se cochent et s'ajoutent. La page montre ce que le serveur écrira : le texte copié dans la langue par défaut, la langue qui sera effacée, la valeur gardée. Les textes de la proposition sont affichés comme du texte, isolés des caractères bidirectionnels, et les adresses en entier, sans lien cliquable. Un lien déjà présent ne se coche pas, et les limites des liens et des projets sont expliquées. Un projet sans adresse n'est ajouté que si l'étudiant la saisit, avec un lien vers l'import GitHub. Tant qu'une étape n'a pas de lieu, le parcours ne peut pas être remplacé, la page dit pourquoi et le reste peut s'appliquer. Sur un portfolio publié, appliquer ou revenir en arrière demande une confirmation qui dit que le site change aussitôt ; annuler n'envoie rien. « Revenir à la version d'avant » demande toujours confirmation et prévient quand des modifications faites depuis seront perdues. Une proposition expirée ou déjà appliquée est dite. Un refus laisse les choix en place, et quitter la page avec des choix demande confirmation.
- Page du profil `/profile` (avec un portfolio) : l'avatar vient en premier. L'image choisie est prévisualisée, recadrée au carré, puis envoyée avec « Enregistrer » ou abandonnée avec « Annuler » ; un fichier vide, de plus de 10 Mio ou que le navigateur ne sait pas afficher n'est pas envoyé. Le retrait demande confirmation. Le profil, la disponibilité et les liens s'enregistrent séparément, avec les seuls champs modifiés pour le profil. Les champs français et anglais sont séparés, l'anglais étant annoncé comme facultatif quand la langue par défaut est le français. Les longueurs sont affichées et vérifiées avant l'envoi, les refus du serveur apparaissent sur leur champ, et après une panne la saisie reste en place. Les liens s'ajoutent, se suppriment et se réordonnent avec des boutons, et seules les adresses `https` sont acceptées. Quitter la page, fermer l'onglet ou se déconnecter avec des modifications non enregistrées demande confirmation ; une session finie redirige sans attendre. Sur un portfolio publié, la page rappelle que chaque enregistrement change le site tout de suite.
- Page du parcours `/path` (avec un portfolio) : les étapes (formation, expérience ou objectif) s'ajoutent, se modifient dans la liste et se suppriment après confirmation. « En cours » (« Sans date de fin » pour un objectif) masque la date de fin ; les technologies se saisissent une par ligne. Les dates incomplètes ou incohérentes, les longueurs et la limite d'étapes sont signalées sur la saisie, qui reste en place. Les boutons « Monter » et « Descendre » enregistrent l'ordre tout de suite, à la souris comme au clavier, et l'annoncent aux lecteurs d'écran ; en cas d'échec, l'ordre précédent revient avec un message. Un élément déjà supprimé ailleurs met la liste à jour, sans erreur bloquante.
- Page des compétences `/skills` (avec un portfolio) : les compétences sont groupées par catégorie, comme sur le site, avec les mêmes comportements que la page du parcours. Une compétence se déplace dans sa catégorie, et une catégorie se déplace en entier ; l'ordre envoyé est celui des catégories mises bout à bout. Un doublon dans une catégorie est signalé sur le nom.
- Page des projets `/projects` (avec un portfolio) : à côté de la liste, l'aperçu du site montre la page Projets (l'accueil du portfolio si elle est masquée), en largeur téléphone, mis à jour à chaque enregistrement ; sous 760 px de large, il est derrière un bouton, au-dessus de la liste. La liste dit pour chaque projet s'il est jouable ou n'est qu'un lien. Les projets s'ajoutent (un projet déjà en ligne, avec son nom et l'adresse de sa démo, ou un projet à rendre jouable ici, avec son nom et son ZIP ou un dossier d'un dépôt GitHub), se modifient dans la liste et se suppriment après une confirmation qui les nomme. La limite de l'offre est affichée (« 3 projets sur 5 ») ; une fois atteinte, l'ajout est désactivé avec une explication, et un refus du serveur laisse la saisie en place. La description se saisit en français et en anglais, les technologies et les contributeurs un par ligne. La [vignette](#vignette) s'ajoute depuis le formulaire de modification, une fois le projet créé : l'image choisie est prévisualisée, puis envoyée avec « Enregistrer », avant les autres changements, ou abandonnée avec « Annuler » ; un fichier vide, de plus de 10 Mio ou que le navigateur ne sait pas afficher n'est pas envoyé, et une image refusée n'enregistre rien. La liste montre la vignette entière, et son retrait demande confirmation. L'adresse de la page peut rester vide à la création ; la changer sur un projet publié prévient que l'ancien lien ne marchera plus. Les refus du serveur apparaissent sur leur champ, et une adresse sans `https` est expliquée. L'ordre se change comme sur la page du parcours, avec des flèches « Monter » et « Descendre » nommées d'après le projet ; la publication et la mise en avant s'enregistrent tout de suite depuis la liste, et l'état précédent revient avec un message en cas d'échec. Chaque projet publié mène à sa page publique, ou à son aperçu dans un nouvel onglet tant que le portfolio est un brouillon ; un projet masqué, une page Projets masquée ou un portfolio suspendu sont signalés à la place du lien. À la création d'un projet, les fichiers sont facultatifs : « Aucun fichier, seulement un lien » (par défaut, l'adresse de la démo est alors obligatoire), « Un dossier d'un dépôt GitHub » ou « Un fichier ZIP ». Un projet de la liste se rend jouable, ou remplace ses fichiers, avec l'un des deux derniers ; le dossier est proposé d'abord si son adresse de dépôt est sur GitHub, et son dépôt est alors déjà choisi. Le premier dossier proposé est présélectionné. Sans dossier possible, c'est expliqué et le ZIP reste proposé, comme après un échec de GitHub, qu'on peut réessayer. Une adresse de dépôt vide est remplie avec celle du dépôt choisi, et les fichiers ignorés sont listés avec le résultat. Un ZIP s'envoie avec le sélecteur de fichier ou en le déposant sur sa zone ; un fichier qui n'est pas un ZIP, vide ou trop lourd pour l'offre n'est pas envoyé. Un fichier modifié, déplacé ou devenu illisible depuis qu'il a été choisi n'est pas envoyé non plus : la page demande de le choisir à nouveau, et dit la même chose si l'envoi échoue pour cette raison avant que tout soit parti. La progression puis la vérification des fichiers sont affichées, l'envoi s'annule, et la version actuelle reste en ligne tant que la nouvelle n'est pas prête. Un refus dit quoi corriger et le fichier reste choisi ; les ressources externes qui seront bloquées sont listées, et une aide explique comment préparer le ZIP d'un projet compilé. Après une annulation ou une coupure une fois le fichier entièrement parti, la page relit les projets. À la création, le projet enregistré malgré une coupure est repris sans second envoi, et celui enregistré malgré une annulation est supprimé. Sur un projet de la liste, elle n'affirme que la nouvelle version est enregistrée que si le projet est devenu jouable ; sinon elle dit que la version est peut-être déjà en ligne, à vérifier, et qu'un nouvel envoi est sans risque, et le redit si un envoi suivant vers un projet toujours pas jouable est annulé. Sur un projet sans page (masqué, page Projets masquée, portfolio suspendu), ces messages ne parlent ni de page à essayer ni de mise en ligne. L'espace utilisé et la limite de l'offre sont affichés.
- Page d'import GitHub `/projects/import` (avec un portfolio), ouverte par « Importer depuis GitHub » sur la page des projets : les [dépôts](#import-github) sont listés avec leur nom, leur description, leur langage et leur date de dernier envoi, et se cherchent par nom, sans tenir compte des accents ni de la casse. Un dépôt se coche en cliquant n'importe où sur sa ligne ; un dépôt déjà importé est signalé et ne se coche pas. La sélection s'arrête aux places restantes de l'offre, et à 30 dépôts par import, avec une explication. Sans aucun dépôt public, la page l'explique et propose d'ajouter un projet à la main. Après l'import, le dashboard revient à `/projects`, qui affiche le résultat de chaque dépôt : importé, déjà présent ou refusé, avec la raison. La page reste affichée, avec ces résultats, si GitHub a interrompu l'import ou si aucun projet n'en ressort : seuls les dépôts à réessayer restent cochés. Après une coupure ou une limite de débit, toute la sélection reste cochée pour un nouvel essai, un dépôt n'étant jamais importé deux fois. La page s'utilise au clavier et sur un écran étroit.
- Page « Apparence et publication » `/appearance` (avec un portfolio), « Apparence » dans la navigation : la page relit le portfolio avant d'afficher quoi que ce soit, puis réunit la publication, les réglages et l'aperçu sur un seul écran.
  - Réglages : modèle, mode, polices, couleurs claires et sombres, pages masquées et achievements (désactivés par défaut, avec ce qu'en verra un recruteur). `config` ne contient que les écarts au modèle : ce qui n'est pas touché suit le modèle, et changer de modèle puis revenir ne perd rien. « Revenir aux valeurs du modèle » retire le mode, les couleurs et les polices, pas les pages ni les achievements. Rien n'est envoyé avant l'enregistrement ; un code couleur invalide l'empêche et reçoit le focus.
  - Contraste : un avertissement, qui n'empêche jamais d'enregistrer, nomme chaque paire sous 4,5:1 (WCAG 2) : texte, texte secondaire et accent sur le fond et sur le fond des cartes. Une paire dont les deux couleurs ont les valeurs par défaut du modèle actuel n'est pas signalée, l'étudiant n'ayant choisi ni l'une ni l'autre ; dès que l'une des deux diffère, elle est vérifiée. Seules les palettes que le mode affiche sont vérifiées.
  - Aperçu : le [vrai rendu](#aperçu-privé) des réglages non enregistrés, en largeur ordinateur (1280 × 800) ou téléphone (390 × 844, choisie par défaut sous 760 px de large), réduit à la place disponible, sous une barre qui donne l'adresse du portfolio. Ce composant est le même sur la page d'accueil, où il montre les réglages enregistrés. Sur cette page, sous 760 px, il est replié en haut, derrière « Voir l’aperçu de mon portfolio ». Il dit si le portfolio est en ligne, se recharge avec « Recharger l’aperçu » et s'ouvre dans un nouvel onglet avec « Ouvrir en grand ». Il est recréé 600 ms après le dernier changement, pas après un simple enregistrement, et suspendu tant qu'un code couleur est invalide. Expiré ou en échec, il se recharge sans perdre les réglages. L'iframe est sur l'origine des portfolios, donc sans accès au dashboard, avec `referrerpolicy="no-referrer"`, `allow="fullscreen; gamepad; autoplay"` et `sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-downloads"` : le lecteur des projets jouables ne peut pas avoir plus de droits que la page qui le contient. Jamais `allow-top-navigation`.
  - Publication : en brouillon, la future adresse et « Publier », indisponible tant que des réglages ne sont pas enregistrés ; ce qui manque est listé avec un lien vers `/profile`. Un brouillon dont l'accroche dans la langue par défaut est encore celle par défaut le dit, avec un lien vers `/profile`, sans empêcher de publier. Publié, l'adresse, « Copier mon lien » et « Dépublier » après confirmation. Le clic sur « Copier mon lien » [note la première copie](#apparence-et-publication), sans l'attendre : son échec ne change ni la copie ni son message. Suspendu : l'état est affiché, avec le motif quand l'API le donne, sans publication, dépublication ni aperçu ; les réglages restent modifiables.

**Limites de débit**

Au-delà d'une limite, la réponse est 429 avec `Retry-After`, le nombre de secondes à attendre, et le corps `{error: "Too many requests"}` (le même message en texte pour un fichier de projet). Les deux routes de la connexion GitHub, le départ et le retour, font exception : un refus y répond 302 vers `<APP_ORIGIN>/login?error=rate_limited`, jamais en JSON, sans `Retry-After` ni cookie. Les seuils se changent dans `backend/src/common/rate-limits/rate-limits.ts` ; ce tableau est identique au code, ce qu'un test vérifie.

| Usage | Limite | Par | Code |
|---|---|---|---|
| API avec session | 300 par minute | compte | `apiAccount` |
| API sans session | 300 par minute | adresse | `apiAddress` |
| Connexion | 60 par minute | adresse | `signIn` |
| Vérification de pseudo | 60 par minute | compte | `usernameCheck` |
| Suppression du compte | 5 par minute | compte | `accountDeletion` |
| Envoi de ZIP ou d'un dossier de dépôt (création et remplacement) | 10 par heure | compte | `projectUpload` |
| Import GitHub | 30 par heure | compte | `githubImport` |
| Dossiers d'un dépôt GitHub | 30 par minute | compte | `githubFolders` |
| Envoi d'images (avatar et vignettes) | 30 par heure | compte | `imageUpload` |
| Aperçus | 30 par minute | compte | `preview` |
| Signalements | 10 par heure | adresse | `report` |
| Messages de retour | 10 par heure | compte | `feedback` |
| Import de CV | 30 par heure | compte | `cvImport` |
| Génération du CV en PDF | 30 par heure | compte | `cvGeneration` |
| Vues | 120 par minute | adresse | `view` |
| Fichiers de projet | 6 000 par minute | adresse | `projectFiles` |

- Les deux premières lignes couvrent tout `/api` : une route qui exige une session est comptée par compte, une route publique par adresse, même si un cookie de session est envoyé. Les autres lignes s'y ajoutent pour leur usage, et une requête refusée par la limite de `/api` n'entame pas celle de l'usage. Les [vues](#vues) et les fichiers de projet sont hors de `/api` et n'ont que leur propre limite.
- Une requête est d'abord comptée par la limite de `/api`, puis son `Origin` est vérifié, puis elle est comptée par la limite de son usage. Une écriture refusée pour son `Origin` (403) n'entame donc aucune limite d'usage ; sur `/api`, elle est toujours comptée par adresse, même avec un cookie de session, qui n'est pas lu.
- Sur une route à session, une session absente, falsifiée, expirée, révoquée ou d'un compte supprimé est comptée par adresse et n'entame jamais le quota du compte.
- Une session refusée parce qu'elle est révoquée ou que son compte est supprimé est retenue en mémoire (identifiant du compte et version de session) pendant 15 minutes, la durée d'un jeton d'accès, 10 000 au plus : la base n'est plus relue pour elle. Une nouvelle connexion a une autre version et n'est pas concernée.
- La fenêtre est fixe : elle commence à la première requête et les suivantes ne la prolongent pas.
- Le serveur garde l'adresse IP en mémoire seulement, le temps de la limite (une heure environ au plus), sans l'écrire ni la journaliser. Les adresses IPv6 sont regroupées par préfixe `/64`.
- Chaque limite retient 20 000 clés au plus, puis oublie la plus ancienne. Les compteurs sont perdus au redémarrage et propres à un processus serveur.
- `TRUST_PROXY_HOPS` donne le nombre de proxys devant le serveur (0 par défaut, 1 derrière un Cloudflare Tunnel) : seule l'adresse écrite par le proxy compte. Le nginx de l'image du dashboard transmet `X-Forwarded-For` sans y ajouter d'adresse et ne compte pas : la valeur est la même pour `/api` et pour les portfolios, qui ne passent pas par lui.

**HTTPS et dashboard**
- Quand les trois origines sont en `https`, toute réponse des portfolios, des projets, d'un hôte inconnu et de l'application porte `Strict-Transport-Security: max-age=31536000`, avec `includeSubDomains` en plus pour la seule API de l'application.
- En `http`, comme en développement, les portfolios, les projets et un hôte inconnu n'envoient pas cet en-tête.
- Les pages et les fichiers du dashboard le portent quand le proxy devant leur nginx annonce `https` dans `X-Forwarded-Proto`, et jamais sinon.

Le nginx de l'image du dashboard limite ses pages et ses fichiers au dashboard lui-même, à l'aperçu et à Turnstile, avec cette CSP :
```
default-src 'none'; script-src 'self' https://challenges.cloudflare.com;
style-src 'self' 'unsafe-inline'; img-src 'self' blob:; font-src 'self'; connect-src 'self';
frame-src <origine des portfolios> https://challenges.cloudflare.com; form-action 'none';
base-uri 'none'; object-src 'none'; frame-ancestors 'none'
```
`'unsafe-inline'` ne vaut que pour les styles, que les boîtes de dialogue insèrent dans la page.

**Projets jouables**

Un projet est le code d'un inconnu. Il est isolé par le bac à sable du navigateur et par les en-têtes de ses fichiers, pas par son nom de domaine : il peut partager celui des portfolios.

- **Origine opaque** : le lecteur charge le projet dans une iframe `sandbox="allow-scripts allow-forms allow-modals allow-pointer-lock"`, avec `referrerpolicy="no-referrer"` et, sur la page du projet, `allow="fullscreen; gamepad; autoplay"`. En pleine page, `allow="gamepad; autoplay"` : le projet ne peut pas passer lui-même en plein écran, où il cacherait le bandeau et montrerait une fausse page. Le bouton « Plein écran » du bandeau y met le bandeau et le projet ensemble. Les deux lecteurs sont écrits par un seul code (`platform/project-frame`). Le bandeau appartient à la page de la plateforme : le projet ne peut ni le cacher, ni le modifier, ni couvrir son contenu. La CSP des fichiers répète la directive `sandbox`, qui vaut donc aussi quand le fichier est ouvert hors du lecteur. Sans `allow-same-origin`, le projet n'a ni cookie, ni IndexedDB, ni service worker, ni accès au stockage du domaine. Jamais `allow-same-origin`, `allow-popups`, `allow-downloads` ni `allow-top-navigation`.
- **Internet bloqué** : chaque fichier d'un projet, quel que soit son type, porte cette CSP, où `<projet>` est l'origine exacte du projet :
  ```
  default-src <projet> data: blob: 'unsafe-inline' 'unsafe-eval'; object-src 'none';
  base-uri <projet>; form-action <projet>; frame-ancestors <origine des portfolios>;
  sandbox allow-scripts allow-forms allow-modals allow-pointer-lock
  ```
  La page du portfolio n'autorise dans ses iframes que cette origine (`frame-src`) : le projet ne peut pas envoyer son cadre vers un autre site.
- **Appareil** : `Permissions-Policy` refuse `camera`, `microphone`, `geolocation`, `clipboard-read`, `clipboard-write`, `display-capture`, `usb`, `serial`, `hid`, `bluetooth`, `midi` et `payment`.
- **Connexions** : `Connection-Allowlist: (response-origin)` limite les connexions du projet à sa propre origine, `preconnect` et WebRTC compris, dans les navigateurs qui appliquent cet en-tête. Il accompagne la CSP seulement quand la requête porte `Sec-Fetch-Dest` : sans cet en-tête de requête, c'est le script de la page qui renvoie vers la pleine page du projet (voir « Ouverture directe »), un changement d'origine que la liste bloquerait. Les navigateurs n'envoient les en-têtes `Sec-Fetch-*` qu'aux adresses `https` et à `localhost` : une instance servie en `http` sur un autre nom n'a pas cette protection.
- **Autres en-têtes** : `Access-Control-Allow-Origin: *` sans identifiants (une origine opaque en a besoin pour ses modules, ses `fetch`, ses polices et son WebAssembly), `X-DNS-Prefetch-Control: off`, `Origin-Agent-Cluster: ?1`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`. Une requête `OPTIONS` reçoit 204 sans rien lire en base. Aucune autre réponse du serveur ne porte d'en-tête CORS.
- **Cache** : fichiers servis en flux depuis le S3 par le backend, avec `Cache-Control: no-cache` (revalidation à chaque requête), `no-store` pour un aperçu. Un projet masqué, suspendu ou supprimé répond 404 dès la requête suivante. Les fichiers et les redirections portent `Vary: Sec-Fetch-Dest`.
- **Ouverture directe** : une requête `Sec-Fetch-Dest: document` sur un fichier publié reçoit 302 (`no-store`) vers `<SITE_ORIGIN>/<pseudo>/projects/<slug>/play`, où se trouve le signalement ; sur un identifiant temporaire d'aperçu, 404. L'adresse de la redirection vient de la base, jamais de la requête. Un navigateur sans en-têtes `Sec-Fetch-*` reçoit le fichier, et c'est le script de sauvegarde qui renvoie vers cette pleine page.

**Sauvegarde locale des projets.** Une origine opaque n'a pas de `localStorage` : la plateforme le remplace.

- Le serveur insère son script (`platform/project/project-storage.js`) avant tout code, dans chaque page HTML servie à une iframe (`Sec-Fetch-Dest` égal à `iframe` ou `frame`, ou absent). Un `fetch` du projet sur ses propres pages reçoit le fichier tel quel. `localStorage` et `sessionStorage` sont des objets en mémoire avec le comportement de `Storage`.
- Le lecteur garde la sauvegarde `localStorage` dans le `localStorage` du site, sous `pl-save:<public_id>`, et celle de `sessionStorage` en mémoire, le temps de la page. Un projet ne reçoit que la sienne. La page du projet et la pleine page partagent la même sauvegarde `localStorage`. Au retour sur l'une d'elles par le bouton « Précédent » du navigateur, le projet repart avec la sauvegarde la plus récente.
- 256 000 caractères au plus par zone, comptés sur la sauvegarde sérialisée : au-delà, `setItem` lève `QuotaExceededError` et garde l'ancienne valeur. Le lecteur applique la même limite.
- À l'ouverture, la sauvegarde arrive dans le fragment de l'adresse (`#pl-save=<base64url>`), retiré avant les scripts du projet. Ensuite, trois messages `postMessage` : `pl-storage-request` (le projet demande sa sauvegarde après une navigation interne), `pl-storage-restore` (`local`, `session`) et `pl-storage-save` (`area`, `text`). Le lecteur n'accepte que les messages de sa propre iframe, d'origine `"null"`, et ne stocke que du texte, sans jamais l'interpréter.
- Dans un aperçu privé, la sauvegarde reste en mémoire et ne touche pas à celle de la version publique.

**Limites connues des projets jouables** (les quatre premières sont mesurées dans Chrome)

- WebRTC est bloqué dans Chrome 159, depuis la page du projet comme depuis les cadres `srcdoc` et `blob:` qu'elle crée. Dans un navigateur qui n'applique pas `Connection-Allowlist` (Firefox et Safari n'ont pas été testés), un projet peut révéler l'adresse IP du joueur à un serveur extérieur.
- De même, `<link rel="preconnect">` est bloqué dans Chrome 159, cadres compris, mais dans un navigateur qui n'applique pas cet en-tête il ouvre une connexion vers n'importe quel hôte. Aucune requête n'est envoyée mais, comme WebRTC, c'est une sortie possible pour ce que le joueur tape dans le projet, par le nom d'hôte choisi. Le projet n'a accès à aucun compte ni cookie.
- `document.execCommand('copy')` après un clic du joueur écrit dans le presse-papiers. L'API `navigator.clipboard` est refusée.
- Une sauvegarde écrite seulement quand la page du projet se ferme (`pagehide`) est perdue ; écrite pendant le jeu, elle est gardée.
- Un projet peut afficher un contenu trompeur ou utiliser beaucoup de processeur : c'est le rôle du signalement et de la suspension.
- Ne marchent pas : bibliothèques chargées depuis un CDN, polices Google, API externes, IndexedDB, `new Worker('fichier.js')` (un worker créé depuis un `blob:` marche), lecture des pixels d'une image chargée sans `crossorigin`, `<audio>` ou `<video>` passés dans Web Audio sans `crossorigin`.
- Les liens externes et les nouvelles fenêtres ne s'ouvrent pas. Rien ne se télécharge : un lien `download` vers un fichier du projet l'ouvre à la place de la page.
- Le script de sauvegarde n'est inséré que dans le HTML : dans un SVG ou un XML ouvert comme page, `localStorage` lève une erreur.
- Les sauvegardes de tous les projets partagent le quota du domaine des portfolios : des projets qui le remplissent peuvent empêcher les autres d'enregistrer. Deux onglets sur le même projet : la dernière écriture l'emporte.

**ZIP (bêta)** : l'archive d'un site statique est vérifiée et décompressée en entier avant le premier envoi vers le S3. Voir `services/projectArchive.js` de `dynamic-portfolio`.
- **Chemins refusés** : absolus, lettre de lecteur, `..`, `.`, segment vide, antislash, caractère de contrôle ou non-caractère Unicode. Les noms sont lus en UTF-8 (sinon CP437), puis normalisés en NFC.
- **Entrées refusées** : liens symboliques et fichiers spéciaux, entrées chiffrées, noms en double (casse et forme Unicode comprises), dossier et fichier du même nom, fichiers cachés (même règle que le service des fichiers). `__MACOSX` et `.DS_Store` sont ignorés.
- **Extensions acceptées** (liste fermée, sans tenir compte de la casse) : `html htm css js mjs map` ; `png jpg jpeg gif webp avif apng svg ico bmp` ; `mp3 ogg oga opus wav m4a aac flac weba mid` ; `mp4 m4v webm ogv mov` ; `woff woff2 ttf otf eot` ; `json geojson webmanifest xml txt md csv tsv yaml yml vtt srt` ; `wasm` ; `bin data mem pck unityweb glb gltf obj mtl hdr ktx2 fnt atlas tmx tmj tsj glsl vert frag wgsl`. Tout autre fichier est refusé avec son nom. Le type MIME est déduit de l'extension par le serveur.
- **`index.html`** est obligatoire à la racine. Si tout est dans un seul dossier, l'erreur le nomme et demande de compresser son contenu.
- **Limites** : taille de l'archive et taille **réellement décompressée** (comptée pendant l'extraction, arrêt au premier dépassement, sans croire les tailles annoncées), toutes deux égales à `plans.max_bundle_bytes` ; 2 000 fichiers (et quatre fois plus d'entrées au total) ; chemins de 255 octets au plus ; 32 dossiers de profondeur au plus.
- **Archive invalide** : illisible, tronquée, compression autre que « stocké » ou « deflate », taille ou CRC-32 différents de ceux annoncés, entrées dont les tailles compressées additionnées dépassent la taille de l'archive, champ supplémentaire ou commentaire d'une entrée de plus de 1 024 octets.
- **Avertissements**, jamais de refus : les adresses externes chargées par les fichiers HTML et CSS (script, style, image, police, média), bloquées à l'exécution. Seuls les 2 premiers Mio de chaque fichier sont lus, 100 avertissements au plus.
- **Écriture** : uniquement dans un dossier temporaire, sous des noms générés, effacé même en cas d'erreur. Rien n'est exécuté. Chaque envoi va dans un nouveau dossier `bundle-<aléatoire>` ; si un fichier échoue, tous ceux de l'archive sont supprimés du S3.

**Quotas** : la base ne les bloque pas. Dans une transaction, verrouiller la ligne du portfolio (`SELECT … FOR UPDATE`), puis compter, puis insérer ou remplacer. Une vérification faite avant la réception d'un fichier n'est qu'un confort.

**Vie privée** : pas d'IP, de user-agent ni de cookie dans les statistiques. Pour les [vues](#vues), seuls un portfolio, un jour et un nombre sont enregistrés, sans identifiant de visiteur. Les [messages de retour](#messages-de-retour) ne sont montrés qu'à leur auteur, dans son export, et aux administrateurs, ne sont jamais journalisés ni envoyés à Bugsink, et sont effacés avec le compte. Les signalements gardent une copie du pseudo, de l'adresse et du titre du projet signalé, et l'e-mail du signaleur s'il le donne, qui ne sert qu'à lui répondre et n'est jamais montré au propriétaire signalé ; Turnstile, sur la seule page de signalement, fait traiter à Cloudflare l'adresse IP et des informations sur le navigateur du visiteur ; ils survivent à la suppression de leur cible et sont [effacés 30 jours après leur traitement](#signalements). Supprimer un compte efface ses autres lignes en cascade puis, une fois cette suppression validée en base, tous les fichiers S3 sous `portfolios/<id>/`. Si le stockage est en panne, le compte est supprimé quand même et l'échec est journalisé sans donnée personnelle ; les fichiers restants, qu'aucune ligne ne désigne plus, sont effacés par le [nettoyage périodique](#fichiers-jouables). Les images d'un portfolio sont servies avec `Cache-Control: no-cache` : le navigateur les revalide à chaque affichage.

**Import de CV**
- Rien n'est envoyé à Cloudflare sans session ni sans accord explicite (`consent` égal à `true`) : sans lui, le PDF n'est pas même lu.
- Les limites d'1 import par heure et par compte et de 100 par jour sont gardées en base et vérifiées à la réservation de l'appel, en une transaction, avant l'envoi : des requêtes simultanées n'en font pas passer davantage, et un redémarrage ne les efface pas.
- Le texte d'un CV est l'écrit d'un inconnu : le serveur fait un seul appel à Cloudflare Workers AI, sans outil et sans secret dans la conversation, sans nouvel essai, avec ce texte, débarrassé de ses caractères invisibles et de contrôle (une tabulation devient une espace, les retours à la ligne sont gardés), entre deux marques tirées au hasard à chaque appel.
- La réflexion du modèle est désactivée et la réponse est bornée : 8 000 jetons, 120 secondes, 8 Mio reçus, 64 Ki caractères par ligne et 100 000 caractères de texte. Au-delà d'une borne de réception, la lecture s'arrête et la connexion est coupée.
- La réponse est une entrée non fiable : seuls les champs connus sont lus, avec les limites de l'API du portfolio, sans nom affiché ni e-mail de contact, et les textes restent du texte simple.
- Un lien proposé est toujours l'un de ceux que le serveur a trouvés dans le CV, tel qu'il l'a lu, en `https` ; tout autre lien est rejeté. Un lien écrit dans le CV par un tiers est donc proposé : c'est l'étudiant qui décide.
- Ni le texte du CV, ni la réponse, ni le jeton ne sont journalisés : un échec écrit une seule ligne, avec une raison fixe.
- [Appliquer un import](#appliquer-une-proposition) et revenir en arrière exigent la session du propriétaire et ne portent que sur son compte : le navigateur n'envoie que des choix, des lieux d'étape et des adresses de démo, le reste venant de la proposition gardée par le serveur, et chacun s'écrit en une seule transaction, qu'un refus ou une panne ne laisse jamais à moitié faite. La [proposition en attente](#import-de-cv) n'est rendue qu'à la session de son compte.

**CV en PDF**
- Le contenu d'un portfolio est l'écrit d'un inconnu : il est mis en page dans un thread séparé, sans variable d'environnement, une génération à la fois, avec une durée et une mémoire bornées.
- Les textes sont écrits comme du texte dans le PDF, jamais interprétés ; les caractères invisibles et de contrôle en sont retirés. Seules des adresses `https`, `mailto:` et `tel:` sont cliquables, plus la propre adresse du portfolio.
- Ni le CV ni son contenu ne sont journalisés : un échec ne donne qu'une raison fixe.
- Les réglages et le PDF exigent la session du propriétaire et ne portent que sur son compte : un autre compte n'y accède pas, et ses projets ne peuvent pas être choisis.
- Un projet masqué ou supprimé n'apparaît jamais dans le CV, même choisi auparavant.
- Le téléphone des réglages n'apparaît que dans le PDF, sur l'écran de son propriétaire et dans son export : jamais sur le portfolio ni sur l'aperçu privé, jamais dans les journaux ni chez Bugsink.
- Le PDF est fabriqué à la demande, jamais stocké, et servi avec `Cache-Control: no-store` et `nosniff`.
- Les générations de CV sont limitées par compte.

**Suivi des erreurs**
- Avec `BUGSINK_DSN`, le serveur envoie à Bugsink ses erreurs inattendues, avec la version du service : celles qui répondent 5xx, et les pannes qu'il absorbe à la connexion, au comptage d'une vue, au chargement du portfolio d'exemple de l'accueil ou de celui d'une page introuvable, à l'effacement des fichiers d'un compte supprimé, à la purge des signalements, à celle des propositions de CV, au nettoyage du stockage et pendant un export.
- Une réponse 4xx et un refus volontaire du serveur, 503 compris, n'envoient rien.
- Un événement d'erreur ne contient que le type et le code de l'erreur, les lignes de la pile situées dans le dépôt ou dans Node, le modèle de la route (`GET /_site/:username`, jamais l'adresse demandée), l'environnement, la version et la date.
- Le message de l'erreur n'est jamais envoyé, ni l'adresse, les en-têtes, le corps, l'utilisateur ou le nom de la machine : ni cookie, ni jeton, ni e-mail, ni adresse IP, ni contenu saisi ne partent. Si le message a changé depuis la création de la pile, aucune de ses lignes n'est envoyée. La lecture de la pile s'arrête à la première ligne qui n'en décrit pas un appel, comme le message d'une erreur imbriquée.
- Par minute, 5 événements au plus partent pour une même erreur et 60 en tout, avec 10 envois d'erreurs en attente au plus ; le reste est abandonné. Bugsink garde 10 000 événements au plus.
- Aucune requête n'attend Bugsink : un envoi est abandonné après 5 secondes, et le journal signale une panne une seule fois, sans le DSN.
- Sans `BUGSINK_DSN`, le suivi est coupé. Avec une valeur mal formée, il l'est aussi, le journal nomme la variable sans sa valeur et l'application démarre.
- Avec le suivi, une erreur qui arrête le serveur une fois démarré est écrite dans le journal et envoyée avant l'arrêt, sans compter dans les limites par minute ; l'arrêt n'attend pas plus de 2 secondes.
- Le dashboard, les portfolios et les projets n'envoient rien depuis le navigateur : leurs CSP ne changent pas avec le suivi.

## Schéma de base

`docs/schema/001-mvp.sql`, testé sur MariaDB 10.11. `002-v2.sql` et `004-achievements-pro.sql` sont prévus pour la [v2](roadmap-v2.md), `003-v3.sql` pour la v3.
