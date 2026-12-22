export const texts = {
  pageTitle: (page: string, appName: string) => `${page} · ${appName}`,
  common: {
    loading: 'Chargement…',
    retry: 'Réessayer',
  },
  layout: {
    skipToContent: 'Aller au contenu',
    navigation: 'Navigation principale',
    home: 'Accueil',
    account: 'Mon compte',
    onboarding: 'Créer mon portfolio',
    signOut: 'Se déconnecter',
    signOutFailed: 'La déconnexion a échoué.',
  },
  login: {
    title: 'Connexion',
    intro: 'Connectez-vous pour gérer votre portfolio.',
    signIn: 'Se connecter avec GitHub',
    expired: 'Votre session a expiré. Reconnectez-vous pour continuer.',
    signedOut: 'Vous êtes déconnecté.',
    deleted: 'Votre compte et vos données ont été supprimés.',
    unknownError: 'La connexion a échoué. Réessayez.',
    errors: {
      invalid_state:
        'La demande de connexion a expiré ou n’est plus valide. Relancez la connexion depuis cette page.',
      access_denied:
        'La connexion a été refusée sur GitHub. Relancez-la et autorisez l’application pour continuer.',
      invalid_code: 'GitHub n’a pas validé la connexion. Relancez la connexion.',
      github_unavailable: 'GitHub ne répond pas pour le moment. Réessayez dans quelques minutes.',
      email_unverified:
        'L’adresse e-mail principale de votre compte GitHub n’est pas vérifiée. Vérifiez-la dans les réglages GitHub, puis reconnectez-vous.',
      email_taken:
        'Un autre compte utilise déjà cette adresse e-mail. Connectez-vous avec le compte GitHub utilisé la première fois, ou changez l’adresse principale de ce compte GitHub.',
      server_error:
        'La connexion a échoué à cause d’une panne de notre côté. Réessayez dans quelques instants.',
    },
  },
  home: {
    title: 'Accueil',
    heading: 'Bienvenue',
    intro: 'Vous êtes connecté. Les informations de votre compte se trouvent dans « Mon compte ».',
    draft:
      'Votre portfolio est un brouillon : personne ne peut encore le voir. Sa future adresse est',
  },
  onboarding: {
    step: (step: number) => `Étape ${step} sur 2`,
    username: {
      title: 'Choisir votre pseudo',
      heading: 'Choisissez votre pseudo',
      label: 'Pseudo',
      rules:
        '3 à 30 caractères : lettres minuscules sans accent, chiffres et traits d’union, sauf au début et à la fin.',
      address: 'Adresse de votre portfolio :',
      placeholder: 'votre-pseudo',
      required: 'Saisissez un pseudo.',
      status: {
        checking: 'Vérification du pseudo…',
        available: 'Ce pseudo est disponible.',
        invalid: 'Ce format n’est pas accepté. Vérifiez la règle ci-dessus.',
        reserved: 'Ce pseudo est réservé. Choisissez-en un autre.',
        taken: 'Ce pseudo est déjà pris. Choisissez-en un autre.',
      },
      continue: 'Continuer',
    },
    template: {
      title: 'Choisir votre modèle',
      heading: 'Choisissez votre modèle',
      legend: 'Modèle',
      address: 'Votre adresse :',
      loading: 'Chargement des modèles…',
      empty: 'Aucun modèle n’est disponible pour le moment.',
      required: 'Choisissez un modèle.',
      unavailable: 'Ce modèle n’est plus disponible. Choisissez-en un autre.',
      back: 'Retour',
      submit: 'Créer mon portfolio',
      creating: 'Création de votre portfolio…',
    },
  },
  account: {
    title: 'Mon compte',
    identity: 'Compte',
    github: 'Compte GitHub lié',
    githubUnknown: 'Non renseigné',
    email: 'Adresse e-mail',
    plan: 'Offre',
    plans: {
      free: 'Gratuit',
      pro: 'Pro',
    },
    export: {
      heading: 'Mes données',
      intro:
        'Téléchargez une archive ZIP avec les données de votre compte et, si vous en avez un, de votre portfolio et de ses fichiers.',
      start: 'Télécharger mes données',
      running: 'Export de vos données en cours…',
      progress: 'Export de vos données',
      received: (amount: string) => `${amount} reçus`,
      done: 'Export terminé : votre navigateur enregistre l’archive.',
      failed: 'L’export a échoué.',
      inProgress:
        'Un export de vos données est déjà en cours. Attendez qu’il se termine, puis réessayez.',
      units: ['o', 'ko', 'Mo', 'Go'],
    },
    deletion: {
      heading: 'Supprimer mon compte',
      intro:
        'La suppression efface définitivement votre compte et ses données. Vous pourrez d’abord les télécharger.',
      open: 'Supprimer mon compte',
      title: 'Supprimer votre compte ?',
      warning: 'La suppression est immédiate et irréversible. Seront effacés :',
      account: ['votre compte et son lien avec GitHub'],
      portfolio: [
        'votre portfolio et sa page publique',
        'vos projets',
        'vos images et vos fichiers',
      ],
      exportFirst: 'Avant de supprimer votre compte, vous pouvez télécharger vos données.',
      confirmUsername: 'Pour confirmer, saisissez votre pseudo :',
      confirmEmail: 'Pour confirmer, saisissez votre adresse e-mail :',
      cancel: 'Annuler',
      submit: 'Supprimer définitivement',
      deleting: 'Suppression de votre compte…',
      failed: 'La suppression a échoué.',
      mismatch:
        'La confirmation ne correspond plus à votre compte. Rechargez la page, puis réessayez.',
    },
  },
  crash: {
    title: 'Un problème est survenu',
    message: 'La page n’a pas pu s’afficher. Rechargez-la ; si le problème persiste, revenez plus tard.',
    reload: 'Recharger la page',
  },
  notFound: {
    title: 'Page introuvable',
    intro: 'Cette adresse ne correspond à aucune page.',
    backHome: 'Retour à l’accueil',
  },
  apiErrors: {
    network: 'Impossible de joindre le serveur. Vérifiez votre connexion Internet, puis réessayez.',
    unauthorized: 'Votre session a expiré. Reconnectez-vous.',
    forbidden: 'Vous n’avez pas le droit d’effectuer cette action.',
    notFound: 'L’élément demandé est introuvable.',
    rateLimited: (seconds?: number) =>
      seconds === undefined
        ? 'Trop de requêtes. Patientez un instant, puis réessayez.'
        : `Trop de requêtes. Réessayez dans ${seconds} ${seconds > 1 ? 'secondes' : 'seconde'}.`,
    server: 'Le serveur rencontre un problème. Réessayez dans quelques instants.',
    unexpected: 'Une erreur inattendue s’est produite. Réessayez.',
  },
}
