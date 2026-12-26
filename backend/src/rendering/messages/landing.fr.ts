import type { LandingMessages } from './messages.interface.js';

export const LANDING_FR: LandingMessages = {
  title: (appName) => `${appName} · Le portfolio des étudiants en informatique`,
  description:
    'Créez votre site portfolio en quelques minutes pour vos candidatures de stage ou d’alternance, avec vos projets web jouables dans la page.',
  heading: 'Votre portfolio en ligne, avec vos projets jouables dans la page',
  intro:
    'Vous cherchez un stage ou une alternance en informatique ? Envoyez un seul lien : le recruteur découvre votre parcours et essaie vos projets sans rien installer.',
  create: 'Créer mon portfolio',
  sign_in_note:
    'Inscription ouverte à tous avec un compte GitHub. Votre première connexion crée votre compte.',
  registration_closed_note:
    'Les inscriptions sont fermées pour le moment. Les comptes existants se connectent toujours.',
  username_placeholder: 'votre-pseudo',
  example_title: (appName) => `Un vrai portfolio fait avec ${appName}`,
  example_link: 'Voir ce portfolio',
  features: [
    {
      title: 'Un contenu, plusieurs modèles',
      text: 'Vous remplissez votre profil, votre parcours et vos projets une seule fois. Vous changez de modèle sans rien ressaisir.',
    },
    {
      title: 'Des projets qui se lancent',
      text: 'Vos sites et jeux statiques s’ouvrent directement dans la page, isolés du reste.',
    },
    {
      title: 'En français et en anglais',
      text: 'Ajoutez vos textes en anglais si vous le souhaitez. Un texte manquant s’affiche dans votre langue principale.',
    },
  ],
};
