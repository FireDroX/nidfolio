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
    profile: 'Profil',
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
  form: {
    counter: (length: number, max: number) => `${length} / ${max} caractères`,
    tooLong: (excess: number) => `${excess} ${excess > 1 ? 'caractères' : 'caractère'} de trop`,
    french: (label: string) => `${label} en français`,
    english: (label: string) => `${label} en anglais`,
    optionalEnglish: (label: string) => `${label} en anglais (facultatif)`,
    saving: 'Enregistrement…',
    dirty: 'Modifications non enregistrées.',
    saved: 'Enregistré.',
    unchanged: 'Aucune modification à enregistrer.',
    notSaved:
      'Vos modifications n’ont pas été enregistrées. Elles sont toujours dans le formulaire.',
    refused: 'Le serveur refuse cette valeur. Vérifiez ce champ.',
  },
  list: {
    up: 'Monter',
    down: 'Descendre',
    remove: 'Supprimer',
    action: (action: string, name: string) => `${action} : ${name}`,
    moved: (name: string, position: number, total: number) =>
      `Déplacé : ${name}, position ${position} sur ${total}.`,
    removed: (name: string, total: number) => `Supprimé : ${name}. Éléments restants : ${total}.`,
  },
  leave: {
    title: 'Quitter sans enregistrer ?',
    description: 'Vos modifications non enregistrées seront perdues.',
    stay: 'Rester sur la page',
    confirm: 'Quitter sans enregistrer',
  },
  profile: {
    title: 'Profil',
    intro:
      'Ces informations apparaissent sur votre portfolio. Chaque partie s’enregistre séparément.',
    published:
      'Votre portfolio est publié : chaque enregistrement change tout de suite le site en ligne, à l’adresse',
    identity: {
      heading: 'Informations',
      save: 'Enregistrer le profil',
      required: 'Obligatoire.',
      displayName: 'Nom affiché',
      displayNameRequired: 'Saisissez le nom à afficher.',
      headline: 'Accroche',
      headlineRequired: 'L’accroche est obligatoire dans cette langue.',
      noEnglishHeadline:
        'Sans elle, votre site est proposé en français seulement, sans version anglaise.',
      bio: 'Présentation courte',
      about: 'À propos',
      englishFallback:
        'S’il manque, la version anglaise affiche le texte français. Cette version n’existe qu’avec une accroche en anglais.',
      location: 'Lieu',
      contactEmail: 'Adresse e-mail publique',
      contactEmailHint: 'Elle est visible par les visiteurs de votre portfolio.',
      contactEmailRefused: 'Cette adresse e-mail n’est pas acceptée. Vérifiez son format.',
    },
    availability: {
      heading: 'Disponibilité',
      save: 'Enregistrer la disponibilité',
      lookingFor: 'Je recherche',
      nothing: 'Rien pour le moment',
      options: {
        internship: 'Un stage',
        apprenticeship: 'Une alternance',
        job: 'Un emploi',
        freelance: 'Des missions en freelance',
      },
      availableFrom: 'Disponible à partir du (facultatif)',
      dateHint: 'Une date passée s’affiche comme « disponible dès maintenant ».',
      dateIncomplete: 'Cette date est incomplète ou n’existe pas. Corrigez-la ou effacez-la.',
      dateRefused: 'Saisissez une date entre le 1er janvier 2000 et le 31 décembre 2099.',
      duration: 'Durée en mois (facultatif)',
      durationHint: 'De 1 à 60 mois.',
      durationRefused: 'Saisissez un nombre entier de mois, de 1 à 60.',
    },
    links: {
      heading: 'Liens',
      save: 'Enregistrer les liens',
      add: 'Ajouter un lien',
      max: (max: number) => `${max} liens maximum.`,
      position: (position: number) => `lien ${position}`,
      legend: (position: number) => `Lien ${position}`,
      kind: 'Type',
      kinds: {
        github: 'GitHub',
        linkedin: 'LinkedIn',
        website: 'Site web',
        other: 'Autre',
      },
      label: 'Texte affiché',
      labelRequired: 'Saisissez le texte à afficher.',
      address: 'Adresse',
      addressHint: 'Elle commence par https://.',
      addressErrors: {
        empty: 'Saisissez une adresse.',
        incomplete: 'Cette adresse est incomplète : elle doit commencer par https://.',
        insecure:
          'Seules les adresses https sont acceptées, car la connexion y est chiffrée. Vérifiez que le site existe en https.',
        credentials:
          'Retirez le nom d’utilisateur ou le mot de passe de l’adresse : elle est publique.',
        encodedTooLong: (max: number) => `Cette adresse dépasse ${max} caractères une fois encodée.`,
      },
      refused: 'Le serveur refuse un des liens. Vérifiez les textes et les adresses.',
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
