# De la v1 à la bêta

La bêta est prête quand dix étudiants créent seuls leur portfolio et l'envoient dans de vraies candidatures.

Point de départ : la v1 (EPIC-1) affiche deux portfolios de démo, avec deux modèles et des projets jouables isolés. Il n'y a ni compte ni dashboard.

## EPIC-2 : Comptes
- Connexion GitHub (`user:email`, e-mail vérifié obligatoire), session en cookies `httpOnly` comme NestWiki, déconnexion. Aucun jeton GitHub conservé.
- Première connexion : choix du pseudo (disponibilité, pseudos réservés), puis du modèle.
- Export de ses données et suppression du compte, fichiers S3 compris.

## EPIC-3 : Dashboard, contenu et apparence
- Profil, disponibilité, liens, parcours, compétences. Champs français et anglais, anglais facultatif.
- Choix du modèle, couleurs, polices, pages masquées. Avertir si le contraste est insuffisant.
- Aperçu du vrai rendu avant publication, puis publier ou dépublier.
- Envoi de l'avatar, réencodé côté serveur.

## EPIC-4 : Projets
- Créer, modifier, ordonner, mettre en avant, publier, supprimer.
- Import des repos publics GitHub, avec nom, description et langages préremplis. Authentifier les appels avec l'identifiant de l'application OAuth pour éviter la limite des appels anonymes.
- Envoi d'un ZIP : validation, extraction, S3, remplacement sans coupure, nettoyage des anciens fichiers.
- Quotas de l'offre, avec test d'ajouts simultanés.
- Vignettes réencodées et stockées dans le S3.

## EPIC-5 : Site public
- Images Open Graph par portfolio et par projet, titres, canoniques, sitemap.
- Compteur de vues par jour, sans donnée sur le visiteur, robots exclus.
- Lien discret « créé avec Nidfolio ».
- Page d'accueil du produit, page 404, mentions légales, confidentialité, conditions d'utilisation.
- Accessibilité et performances des deux modèles sur mobile.
- Achievements intégrés, désactivés par défaut : voir [achievements.md](achievements.md).

## EPIC-6 : Sécurité et modération
- Bouton « Signaler » sur chaque portfolio et chaque projet, protégé contre l'abus.
- Espace admin : signalements, suspension d'un portfolio, coupure immédiate de ses projets jouables.
- Limites de débit, Turnstile sur les formulaires publics.
- Tests de sécurité automatisés : isolation des projets, CSP, échappement, ZIP piégés, accès aux données d'un autre compte.

## EPIC-7 : Mise en ligne et bêta
- Images Docker sur GHCR, déploiement, trois origines derrière Cloudflare Tunnel, sous-domaines génériques du domaine des portfolios pour les projets, sans second domaine.
- Sauvegarde de la base et du S3 par le serveur, pas par le projet, avec un test de restauration avant d'inviter les étudiants.
- Suivi des erreurs du serveur, alertes sur Discord.
- Inscription sur invitation, bouton de retour, mesure des étapes : inscrit, publié, lien partagé.

## Hors bêta : aucun ticket
- V2 : voir [roadmap-v2.md](roadmap-v2.md). Elle commence quand les tickets actuels sont terminés, pendant la bêta.
- V3 : modèles de la communauté.
- Paiement, domaine personnel, modification du HTML/CSS des modèles, MCP.
- Achievements personnalisés, pour l'offre Pro : prévus en v2, voir [achievements.md](achievements.md#achievements-personnalisés-offre-pro-v2).
