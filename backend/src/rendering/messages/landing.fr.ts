import type { LandingMessages } from './messages.interface.js';

export const LANDING_FR: LandingMessages = {
  title: (appName) => `${appName} · Le portfolio des étudiants en informatique`,
  description:
    'Créez votre site portfolio en quelques minutes pour vos candidatures de stage ou d’alternance, avec vos projets web jouables dans la page.',
  heading: 'Votre portfolio en ligne, avec vos projets jouables dans la page',
  intro:
    'Vous cherchez un stage ou une alternance en informatique ? Envoyez un seul lien : le recruteur découvre votre parcours et essaie vos projets sans rien installer.',
  sections_label: 'Sections',
  section_example: 'Voir un exemple',
  section_play: 'Projets jouables',
  section_publish: 'Publier',
  section_free: 'Gratuit',
  claim_label: 'Votre future adresse',
  create: 'Créer mon portfolio',
  sign_in_note:
    'Inscription ouverte à tous avec un compte GitHub. Votre première connexion crée votre compte.',
  registration_closed_note:
    'Les inscriptions sont fermées pour le moment. Les comptes existants se connectent toujours.',
  username_placeholder: 'votre-pseudo',
  example_title: (appName) => `Un vrai portfolio fait avec ${appName}`,
  example_link: 'Voir ce portfolio',
  example_hint:
    'Parcourez-le, puis changez de modèle : le contenu reste, la présentation change.',
  frame_title: 'Aperçu du portfolio d’exemple',
  templates_label: 'Modèle',
  device_label: 'Appareil',
  device_desktop: 'Ordinateur',
  device_phone: 'Téléphone',
  play_title: 'Le recruteur joue avec votre projet',
  play_text:
    'Envoyez un ZIP ou choisissez un dossier GitHub. Votre projet web tourne dans la page de votre portfolio, en plein écran si besoin. Comme sur GitHub Pages, il doit être 100 % statique. Ici, il tourne en plus sans accès à Internet.',
  play_try: 'Essayez : rattrapez les œufs dans le nid.',
  game_label: 'Jeu : déplacez le nid avec la souris, le doigt ou les flèches',
  game_score: 'Œufs rattrapés : {count}',
  game_play: 'Jouer',
  game_pause: 'Pause',
  game_full: 'Plein écran',
  import_title: 'Partez de vos dépôts GitHub',
  import_text:
    'Cochez les dépôts à montrer. Chacun devient un projet que vous complétez.',
  import_legend: 'Exemple de dépôts',
  import_button: 'Importer les dépôts',
  import_one: 'Importer 1 dépôt',
  import_many: 'Importer {count} dépôts',
  import_empty: 'Vos projets importés apparaissent ici.',
  import_created: 'Projet créé, à compléter',
  repositories: [
    { name: 'jeu-de-cartes', language: 'TypeScript' },
    { name: 'meteo-campus', language: 'Vue' },
    { name: 'suivi-de-stages', language: 'PHP' },
  ],
  languages_title: 'En français et en anglais',
  languages_text:
    'Écrivez votre accroche dans les deux langues. Le visiteur choisit la sienne.',
  languages_label: 'Langue de l’exemple',
  sample: {
    headline: 'Développeur web, je cherche une alternance',
    intro:
      'Étudiant en informatique, je construis en React et Node.js. Mes projets tournent en ligne : essayez-les.',
  },
  share_title: 'Un lien qui se présente bien',
  share_text:
    'Dans un message ou sur LinkedIn, votre adresse affiche une image avec votre nom et votre accroche. Votre tableau de bord compte les vues des 30 derniers jours.',
  share_message: 'Bonjour, voici mon portfolio :',
  share_caption: 'Exemple d’aperçu du lien',
  steps_title: 'En ligne en trois gestes',
  steps: [
    {
      title: 'Connectez-vous avec GitHub',
      text: 'Pas de nouveau mot de passe à retenir.',
    },
    {
      title: 'Écrivez votre accroche',
      text: 'Seuls le nom et l’accroche sont obligatoires. Le reste peut attendre.',
    },
    {
      title: 'Publiez',
      text: 'Votre portfolio a son adresse. Vous le modifiez quand vous voulez.',
    },
  ],
  free_title: 'Gratuit pour commencer',
  free_projects: 'projets sur votre portfolio',
  free_unlimited: 'Illimité',
  free_templates: 'modèles, avec couleurs et polices réglables',
  free_bundle: (total) => `par projet jouable, ${total} au total`,
  size_unit: 'Mio',
  paid_note: (templates) => {
    const limits = 'des limites plus hautes';
    if (templates.length === 0) {
      return 'Des limites plus hautes font partie de l’offre Pro, activée à la main.';
    }
    const subject =
      templates.length === 1
        ? `Le modèle ${templates[0]}`
        : `Les modèles ${templates.join(', ')}`;
    return `${subject} et ${limits} font partie de l’offre Pro, activée à la main.`;
  },
  faq_title: 'Vos questions',
  faq: [
    {
      question: 'Quels projets peuvent être joués ?',
      answer:
        'Les pages web 100 % statiques, comme sur GitHub Pages : HTML, CSS et JavaScript, ou le résultat de la compilation. Elles tournent isolées et sans accès à Internet : pas de serveur, d’API ni de CDN. Tous les fichiers doivent être dans le projet.',
    },
    {
      question: 'Faut-il savoir faire du design ?',
      answer:
        'Non. Vous remplissez votre contenu, le modèle s’occupe de la mise en page.',
    },
    {
      question: 'Puis-je récupérer ou supprimer mes données ?',
      answer:
        'Oui. Vous exportez une archive de votre portfolio et vous supprimez votre compte depuis le tableau de bord.',
    },
  ],
};
