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
    signOut: 'Se déconnecter',
    signOutFailed: 'La déconnexion a échoué.',
  },
  login: {
    title: 'Connexion',
    intro: 'Connectez-vous pour gérer votre portfolio.',
    signIn: 'Se connecter avec GitHub',
    expired: 'Votre session a expiré. Reconnectez-vous pour continuer.',
    signedOut: 'Vous êtes déconnecté.',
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
  },
  account: {
    title: 'Mon compte',
    email: 'Adresse e-mail',
    plan: 'Offre',
    plans: {
      free: 'Gratuit',
      pro: 'Pro',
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
