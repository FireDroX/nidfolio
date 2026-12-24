# Roadmap v2

La v2 commence quand les tickets actuels sont terminés, et se fait en même temps que la première bêta (voir [roadmap-beta.md](roadmap-beta.md)). Ses tickets seront créés à ce moment-là : aucun n'existe encore.

L'ordre ci-dessous est une proposition. La refonte passe en premier, car les sujets suivants ajoutent des écrans au dashboard.

## 1. Refonte du dashboard
- Refaire tout le design avec le taste skill : une vraie identité, rien qui ait l'air généré par une IA.
- Une UX qui explique les étapes à faire. Aujourd'hui, l'accueil n'indique ni la prochaine étape, ni ce qui est déjà rempli.
- L'accueil devient le guide : profil, parcours, compétences, projets, apparence, publication. Chaque étape montre si elle est faite et mène au bon écran.
- Une seule action mise en avant à la fois. Seuls le nom et l'accroche restent obligatoires pour publier.
- Une fois le portfolio en ligne, le guide laisse la place au lien à partager et aux vues (FOLIO-51).

À choisir : la direction visuelle, sur maquettes.

## 2. Palettes en direct
- Au choix du modèle, pendant l'inscription, un sélecteur de couleur change toute la palette en temps réel, avec des teintes bien accordées.
- L'étudiant choisit une seule couleur, dont découlent les palettes claire et sombre, toujours lisibles (contraste de 4,5:1).
- Sur la page Apparence, ce sélecteur unique est affiché par défaut. Un paramètre affiche les sélecteurs de toutes les couleurs, pour les modifier au cas par cas.

À savoir : l'aperçu privé demande un portfolio déjà créé et se recharge 600 ms après chaque changement. Le temps réel à l'inscription demande un autre mécanisme.

## 3. Achievements personnalisés (Pro)
- L'étudiant crée ses propres achievements avec un déclencheur pris dans une liste fermée, 20 au maximum : voir [achievements.md](achievements.md#achievements-personnalisés-offre-pro-v2) et `schema/004-achievements-pro.sql`.
- Les achievements intégrés sont déjà faits. Leur style par modèle (FOLIO-69) reste dans les tickets actuels.

## 4. CV en PDF
- Généré depuis le profil, le parcours, les compétences et les projets. Seuls les réglages propres au PDF sont stockés : voir `schema/002-v2.sql`.

## 5. Suivi des ouvertures
- Un lien par destinataire, révocable, pour savoir s'il a été ouvert. Ni IP, ni user-agent, ni cookie, et les robots d'aperçu ne comptent pas : voir `schema/002-v2.sql`.

## 6. Score du portfolio
- Calculé à la demande à partir du contenu, sans table.

## Offre Pro
- Elle fonctionne déjà pour les limites de projets, de taille et de stockage. Elle s'active à la main, avec `users.plan = 'pro'`, tant qu'il n'y a pas de paiement.
- À ajouter en v2 : retirer « Portfolio créé avec Nidfolio » du pied de page des comptes Pro. Aujourd'hui, la mention s'affiche pour tous. À faire après FOLIO-52, qui la transforme en lien.

## Mise en ligne
- Une seule grosse mise à jour, quand tous les tickets de la v2 sont terminés : le produit passe de la `v1.0.0` à la `v2.0.0`. Aucun sujet ne sort séparément.
- Elle n'attend pas que les dix étudiants de la bêta aient publié.

À savoir : pendant le développement de la v2, la bêta reste en `v1.x` (à ne pas confondre avec la « v1 » de [roadmap-beta.md](roadmap-beta.md), qui désigne le socle de l'EPIC-1). Il faudra pouvoir corriger un bug de la `v1` sans mettre en ligne la v2 en cours.

## Hors v2
- V3 : modèles de la communauté.
- Paiement, domaine personnel, modification du HTML/CSS des modèles, MCP.
