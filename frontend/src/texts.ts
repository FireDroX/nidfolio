import { formatDelay } from '#lib/format-delay'

const technologies = {
  label: 'Technologies',
  hint: 'Une par ligne, 20 au plus, de 40 caractères chacune au plus.',
  tooMany: (max: number, count: number) =>
    `${max} technologies au plus : retirez-en ${count - max}.`,
  tooLong: (technology: string, max: number) => `« ${technology} » dépasse ${max} caractères.`,
}

const projectCount = (count: number) => `${count} ${count > 1 ? 'projets' : 'projet'}`

export const texts = {
  pageTitle: (page: string, appName: string) => `${page} · ${appName}`,
  common: {
    loading: 'Chargement…',
    retry: 'Réessayer',
  },
  legal: {
    pages: {
      legal: 'Mentions légales',
      privacy: 'Confidentialité',
      terms: 'Conditions d’utilisation',
    },
    newTab: (label: string) => `${label} (nouvel onglet)`,
  },
  layout: {
    skipToContent: 'Aller au contenu',
    navigation: 'Navigation principale',
    menu: 'Menu',
    home: 'Accueil',
    profile: 'Profil',
    path: 'Parcours',
    skills: 'Compétences',
    projects: 'Projets',
    appearance: 'Apparence',
    account: 'Mon compte',
    onboarding: 'Créer mon portfolio',
    signOut: 'Se déconnecter',
    signOutFailed: 'La déconnexion a échoué.',
  },
  login: {
    title: 'Connexion',
    intro: 'Connectez-vous pour gérer votre portfolio.',
    openRegistration:
      'L’inscription est ouverte à tous : votre première connexion crée votre compte.',
    githubRequired: 'Un compte GitHub est nécessaire.',
    createGithubAccount: 'Créer un compte GitHub',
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
      registration_closed:
        'Les inscriptions sont fermées pour le moment : aucun compte n’a été créé. Si vous avez déjà un compte, connectez-vous avec le compte GitHub utilisé la première fois.',
      rate_limited: 'Trop de connexions depuis votre réseau. Réessayez dans une minute.',
      server_error:
        'La connexion a échoué à cause d’une panne de notre côté. Réessayez dans quelques instants.',
    },
  },
  home: {
    title: 'Accueil',
    heading: 'Votre portfolio',
    stepsLabel: 'Étapes de votre portfolio',
    stepNames: {
      profile: 'Profil',
      path: 'Parcours',
      skills: 'Compétences',
      projects: 'Projets',
      appearance: 'Apparence',
      publication: 'Publication',
    },
    done: 'Fait',
    toDo: 'À faire',
    details: {
      profile: (done: boolean) =>
        done ? 'Nom et accroche remplis' : 'Accroche par défaut à remplacer',
      path: (count: number) =>
        count === 0 ? 'Aucune étape' : `${count} ${count > 1 ? 'étapes' : 'étape'}`,
      skills: (count: number) =>
        count === 0 ? 'Aucune compétence' : `${count} ${count > 1 ? 'compétences' : 'compétence'}`,
      projects: (count: number) =>
        count === 0
          ? 'Aucun projet publié'
          : `${count} ${count > 1 ? 'projets publiés' : 'projet publié'}`,
      appearance: (template: string) => `Modèle ${template}`,
      publication: (state: 'online' | 'ready' | 'waiting') =>
        ({ online: 'En ligne', ready: 'Vous pouvez publier', waiting: 'Après votre accroche' })[
          state
        ],
    },
    next: {
      profile: {
        heading: 'Remplacez l’accroche par défaut.',
        why: (headline: string) =>
          `Votre site affiche « ${headline} ». Dites plutôt, en une phrase, qui vous êtes et ce que vous cherchez.`,
        action: 'Écrire mon accroche',
      },
      path: {
        heading: 'Prochaine étape\u00a0: votre parcours.',
        why: () => 'Une formation ou une expérience, avec son lieu et ses dates.',
        action: 'Ajouter une étape',
      },
      skills: {
        heading: 'Prochaine étape\u00a0: vos compétences.',
        why: () => 'Rangez-les par catégorie : langages, outils, langues.',
        action: 'Ajouter mes compétences',
      },
      projects: {
        heading: 'Prochaine étape\u00a0: un projet.',
        why: () => 'Un lien suffit. Un dossier GitHub ou un ZIP le rend jouable dans la page.',
        action: 'Ajouter un projet',
      },
      publication: {
        heading: 'Tout est prêt. Publiez votre portfolio.',
        why: () => 'Il devient visible à son adresse. Vous pourrez le dépublier à tout moment.',
        action: 'Publier mon portfolio',
      },
    },
    publishNow: 'Publier sans attendre',
    required:
      'Pour publier, seuls votre nom et votre accroche sont obligatoires. Le reste peut attendre.',
    futureAddress: 'Votre future adresse :',
    remaining: 'Pour compléter votre portfolio',
    online: {
      heading: 'Votre portfolio est en ligne.',
      view: 'Voir mon portfolio',
    },
    suspended: {
      heading: 'Votre portfolio est suspendu.',
      explanation:
        'Personne ne peut le voir et il ne peut pas être publié. Vous pouvez toujours modifier votre contenu.',
    },
    views: {
      heading: 'Vues',
      loading: 'Chargement des vues…',
      counted: (total: number, days: number) =>
        `${total > 1 ? 'vues' : 'vue'} sur les ${days} derniers jours`,
      none: (days: number) =>
        `Aucune vue sur les ${days} derniers jours. Partagez l’adresse de votre portfolio pour recevoir vos premières visites.`,
      draft: 'Les vues seront comptées quand votre portfolio sera publié.',
      suspended: 'Les vues ne sont pas comptées tant que votre portfolio est suspendu.',
      note: 'Chaque page affichée compte pour une vue, vos propres visites comprises. Aucune donnée sur vos visiteurs n’est enregistrée.',
    },
  },
  onboarding: {
    step: (step: number) => `Étape ${step} sur 2`,
    progress: {
      names: { username: 'Pseudo', template: 'Modèle' },
      states: { done: 'Fait', current: 'En cours', todo: 'À faire' },
    },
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
      acceptTerms: 'J’ai au moins 15 ans et j’accepte les conditions d’utilisation',
      readTerms: 'Lire les conditions d’utilisation',
      termsRequired: 'Cochez cette case pour continuer.',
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
    addressErrors: {
      empty: 'Saisissez une adresse.',
      incomplete: 'Cette adresse est incomplète : elle doit commencer par https://.',
      insecure:
        'Seules les adresses https sont acceptées, car la connexion y est chiffrée. Vérifiez que le site existe en https.',
      credentials:
        'Retirez le nom d’utilisateur ou le mot de passe de l’adresse : elle est publique.',
    },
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
  collection: {
    edit: 'Modifier',
    cancel: 'Annuler',
    save: 'Enregistrer',
    create: 'Ajouter',
    saved: (name: string) => `Enregistré : ${name}.`,
    added: (name: string) => `Ajouté : ${name}.`,
    group: (name: string) => `catégorie ${name}`,
    groupMoved: (name: string, position: number, total: number) =>
      `Catégorie déplacée : ${name}, position ${position} sur ${total}.`,
    deleteTitle: (name: string) => `Supprimer « ${name} » ?`,
    deleteWarning: 'Cette suppression est définitive.',
    deleting: 'Suppression…',
    gone: 'Cet élément avait déjà été supprimé ailleurs. La liste a été mise à jour.',
    stale: 'La liste avait changé ailleurs : elle a été rechargée.',
    orderFailed: (reason: string) => `L’ordre précédent est revenu. ${reason}`,
    removeFailed: (name: string, reason: string) =>
      `La suppression de « ${name} » a échoué. ${reason}`,
  },
  path: {
    title: 'Parcours',
    intro:
      'Vos formations, vos expériences et vos objectifs, dans l’ordre où votre portfolio les présente. Chaque changement d’ordre est enregistré tout de suite.',
    add: 'Ajouter une étape',
    max: (max: number) => `${max} étapes maximum.`,
    empty: 'Aucune étape pour le moment.',
    example:
      'Par exemple : une formation « BUT Informatique » à l’IUT de Lyon, commencée en septembre 2025 et en cours.',
    newHeading: 'Nouvelle étape',
    editHeading: (title: string) => `Modifier : ${title}`,
    limitReached: (max: number) =>
      `Limite de ${max} étapes atteinte : celle-ci n’a pas été ajoutée. Votre saisie reste dans le formulaire.`,
    kind: 'Type',
    kinds: {
      education: 'Formation',
      experience: 'Expérience',
      next: 'Objectif',
    },
    titleHint: 'Obligatoire. Le nom du diplôme, du poste ou de l’objectif.',
    placeHint: 'Obligatoire. L’école ou l’entreprise, et la ville.',
    descriptionHint: 'Ce que vous y avez appris ou réalisé.',
    stepTitle: 'Titre',
    titleRequired: 'Le titre est obligatoire dans cette langue.',
    place: 'Lieu',
    placeRequired: 'Saisissez le lieu.',
    startedOn: 'Date de début',
    endedOn: 'Date de fin',
    ongoing: {
      education: 'En cours',
      experience: 'En cours',
      next: 'Sans date de fin',
    },
    dateIncomplete: 'Cette date est incomplète ou n’existe pas. Corrigez-la ou effacez-la.',
    dateRefused: 'Saisissez une date entre le 1er janvier 1900 et le 31 décembre 2099.',
    startRequired: (ongoing: string) => `Indiquez une date de début ou décochez « ${ongoing} ».`,
    endRequired: (ongoing: string) => `Indiquez une date de fin ou cochez « ${ongoing} ».`,
    endBeforeStart: 'La date de fin ne peut pas précéder la date de début.',
    storedEndBeforeStart: (ongoing: string) =>
      `Une date de fin antérieure à ce début a été enregistrée ailleurs. Décochez « ${ongoing} » pour la remplacer.`,
    description: 'Description',
    stack: technologies.label,
    stackHint: technologies.hint,
    tooManyTechnologies: technologies.tooMany,
    technologyTooLong: technologies.tooLong,
    period: {
      range: (start: string, end: string) => `${start} – ${end}`,
      since: (start: string) => `depuis ${start}`,
      from: (start: string) => `dès ${start}`,
      until: (end: string) => `jusqu’à ${end}`,
    },
  },
  skills: {
    title: 'Compétences',
    intro:
      'Vos compétences, groupées par catégorie, dans l’ordre où votre portfolio les présente. Chaque changement d’ordre est enregistré tout de suite.',
    add: 'Ajouter une compétence',
    max: (max: number) => `${max} compétences maximum.`,
    empty: 'Aucune compétence pour le moment.',
    example: 'Par exemple : la catégorie « Langages » et le nom « TypeScript ».',
    newHeading: 'Nouvelle compétence',
    editHeading: (name: string) => `Modifier : ${name}`,
    limitReached: (max: number) =>
      `Limite de ${max} compétences atteinte : celle-ci n’a pas été ajoutée. Votre saisie reste dans le formulaire.`,
    category: 'Catégorie',
    categoryHint: 'Obligatoire. Reprenez une catégorie existante ou saisissez-en une nouvelle.',
    categoryRequired: 'Saisissez une catégorie.',
    name: 'Nom',
    nameHint: 'Obligatoire. Une seule compétence, par exemple « TypeScript ».',
    nameRequired: 'Saisissez le nom de la compétence.',
    duplicate: 'Cette compétence existe déjà dans cette catégorie.',
  },
  projects: {
    title: 'Projets',
    intro:
      'Vos projets, dans l’ordre où votre portfolio les présente. Chaque changement d’ordre, de publication ou de mise en avant est enregistré tout de suite.',
    add: 'Ajouter un projet',
    quota: (count: number, max: number) => `${projectCount(count)} sur ${max}`,
    count: projectCount,
    full: (quota: string) =>
      `${quota}. Limite de votre offre atteinte, projets masqués compris : supprimez un projet pour en ajouter un autre.`,
    empty: 'Aucun projet pour le moment.',
    example:
      'Vous pouvez ajouter un projet déjà en ligne, avec son nom et l’adresse https de sa démo, ou le rendre jouable ici à partir d’un dossier d’un dépôt GitHub ou d’un ZIP.',
    newHeading: 'Nouveau projet',
    editHeading: (name: string) => `Modifier : ${name}`,
    limitReached:
      'La limite de projets de votre offre est atteinte : celui-ci n’a pas été ajouté. Votre saisie reste dans le formulaire.',
    required: 'Obligatoire.',
    requiredWithoutFile: 'Obligatoire sans fichier.',
    name: 'Nom',
    nameRequired: 'Saisissez le nom du projet.',
    address: 'Adresse de la page',
    addressHint:
      'Lettres minuscules sans accent, chiffres et traits d’union, sauf au début et à la fin.',
    addressFromName: 'Laissez vide pour la créer à partir du nom.',
    addressPreview: 'Adresse complète :',
    slugRequired: 'Saisissez l’adresse de la page.',
    slugFormat:
      'Utilisez seulement des lettres minuscules sans accent, des chiffres et des traits d’union, sauf au début et à la fin.',
    slugTaken: 'Un autre de vos projets utilise déjà cette adresse. Saisissez-en une autre.',
    oldLink: 'Ce projet est publié : après l’enregistrement, son ancien lien ne marchera plus.',
    type: 'Type',
    noType: 'Sans type',
    types: { game: 'Jeu', webapp: 'Application web', tool: 'Outil' },
    description: 'Description',
    stack: technologies.label,
    stackHint: technologies.hint,
    tooManyTechnologies: technologies.tooMany,
    technologyTooLong: technologies.tooLong,
    contributors: 'Contributeurs',
    contributorsHint: 'Une personne par ligne, 20 au plus, de 80 caractères chacune au plus.',
    tooManyContributors: (max: number, count: number) =>
      `${max} contributeurs au plus : retirez-en ${count - max}.`,
    contributorTooLong: (contributor: string, max: number) =>
      `« ${contributor} » dépasse ${max} caractères.`,
    demo: 'Démo',
    demoHint: 'Adresse du projet en ligne, commençant par https://.',
    repository: 'Dépôt',
    repositoryHint: 'Adresse du code, par exemple sur GitHub, commençant par https://.',
    addressFormat:
      'Écrivez l’adresse en commençant par https:// en minuscules, sans espace ni barre oblique inverse.',
    published: 'Publié',
    hidden: 'Masqué',
    featured: 'Mis en avant',
    playable: 'Jouable',
    linkOnly: 'Lien seul',
    feature: 'Mettre en avant',
    featureHint: 'La page d’accueil montre les trois premiers projets mis en avant.',
    storage: (used: string, max: string) => `Espace utilisé : ${used} sur ${max}.`,
    storageStale: 'L’espace utilisé n’a pas pu être mis à jour.',
    image: {
      label: 'Vignette',
      none: 'Sans vignette',
      hint: 'JPEG, PNG, WebP ou GIF, 10 Mo au plus. L’image est gardée en entier, mais rognée dans les listes : le format paysage (16:10) convient le mieux.',
      creationHint: 'Une fois le projet créé, ajoutez sa vignette avec « Modifier ».',
      currentAlt: (name: string) => `Vignette du projet ${name}`,
      previewAlt: 'Aperçu de la nouvelle vignette',
      loadFailed: 'La vignette n’a pas pu être chargée.',
      empty: 'Ce fichier est vide. Choisissez une image.',
      tooHeavy: 'Cette image dépasse 10 Mo. Choisissez-en une plus légère.',
      undisplayable:
        'Votre navigateur ne peut pas afficher cette image. Choisissez une image JPEG, PNG, WebP ou GIF.',
      refused: 'Ce fichier n’est pas une image JPEG, PNG, WebP ou GIF lisible.',
      tooLarge: 'Cette image dépasse 10 Mo, 25 millions de pixels ou 16 384 pixels de côté.',
      inProgress:
        'Un envoi de vignette est déjà en cours. Attendez qu’il se termine, puis réessayez.',
      savedAlone: 'La vignette est enregistrée, mais pas le reste.',
      remove: 'Retirer la vignette',
      removeTitle: 'Retirer la vignette ?',
      removeWarning: 'Le projet s’affichera sans vignette. Cette suppression est définitive.',
      removeConfirm: 'Retirer',
      cancel: 'Annuler',
      removing: 'Retrait en cours…',
      removed: 'Vignette retirée.',
      notRemoved: 'La vignette n’a pas été retirée.',
    },
    bundle: {
      field: 'Fichier ZIP',
      source: {
        legend: 'Fichiers du projet',
        none: 'Aucun fichier, seulement un lien',
        repository: 'Un dossier d’un dépôt GitHub',
        zip: 'Un fichier ZIP',
      },
      missingFile: 'Choisissez un fichier ZIP.',
      folder: {
        repository: 'Dépôt GitHub',
        choose: 'Choisissez un dépôt',
        folder: 'Dossier à publier',
        root: 'Racine du dépôt',
        hint: 'Seuls les dossiers qui contiennent un index.html sont proposés.',
        truncated: 'La liste des dossiers est incomplète.',
        loading: 'Chargement de vos dépôts…',
        searching: 'Recherche des dossiers…',
        empty:
          'Aucun dépôt public sur votre compte GitHub. Vous pouvez envoyer un fichier ZIP à la place.',
        none: 'Aucun dossier de ce dépôt ne contient d’index.html. Un site construit par GitHub Actions sans être enregistré dans le dépôt n’y est pas. Vous pouvez envoyer un fichier ZIP à la place.',
        orZip: 'Vous pouvez aussi envoyer un fichier ZIP.',
        missing: 'Choisissez un dépôt et un dossier.',
        send: 'Publier le dossier',
      },
      folderRefusals: {
        archive_too_large: () =>
          'Le dépôt entier dépasse la taille permise par votre offre : il est téléchargé en totalité, même pour un seul dossier.',
        extracted_too_large: () =>
          'Les fichiers du dossier dépassent la taille permise par votre offre. Retirez ou allégez les plus lourds.',
        too_many_files: () => 'Le dossier contient trop de fichiers : 2 000 au plus.',
        missing_index: () => 'Il manque index.html dans le dossier choisi.',
        invalid_archive: () => 'Le dépôt n’a pas pu être lu. Réessayez.',
      },
      folderFile: (file: string) =>
        `Un fichier du dossier n’est pas accepté : « ${file} ». Corrigez-le dans le dépôt, puis réessayez.`,
      ignored: 'Ces fichiers n’ont pas été mis en ligne, leur type n’est pas accepté :',
      hint: (max: string) =>
        `Un seul fichier ZIP, de ${max} au plus, avec index.html à la racine. Vous pouvez aussi le déposer ici.`,
      chosen: (name: string, size: string) => `Fichier choisi : ${name} (${size}).`,
      several: 'Déposez un seul fichier ZIP à la fois.',
      notZip: 'Ce fichier n’est pas un ZIP. Choisissez une archive .zip.',
      empty: 'Ce fichier est vide. Choisissez une archive ZIP.',
      tooHeavy: (max: string) =>
        `Ce ZIP dépasse ${max}. Retirez ou allégez des fichiers, puis recréez-le.`,
      open: 'Rendre jouable',
      replace: 'Remplacer les fichiers',
      currentStays: 'La version actuelle reste en ligne jusqu’à ce que la nouvelle soit prête.',
      stillOnline: 'La version actuelle reste en ligne.',
      send: 'Envoyer le fichier',
      progress: 'Envoi du fichier',
      amount: (sent: string, total: string) => `${sent} sur ${total}`,
      sending: 'Envoi en cours…',
      checking: 'Vérification en cours…',
      cancelling: 'Annulation…',
      cancel: 'Annuler l’envoi',
      cancelled: 'Envoi annulé. Rien n’a été mis en ligne.',
      cancelledReplace: 'Envoi annulé. La version actuelle reste en ligne.',
      cancelledTooLate:
        'L’annulation est arrivée trop tard : les nouveaux fichiers sont en place. Renvoyez les fichiers pour voir les ressources externes qu’il utilise.',
      unconfirmed:
        'L’envoi a été interrompu pendant la vérification : la nouvelle version est peut-être déjà en ligne. Pour le vérifier, essayez le projet dans l’aperçu ou sur sa page. Vous pouvez recommencer sans risque.',
      unconfirmedNoPage:
        'L’envoi a été interrompu pendant la vérification : la nouvelle version est peut-être déjà enregistrée. Vous pouvez recommencer sans risque.',
      unreadable:
        'Ce fichier a changé, a été déplacé ou ne peut plus être lu depuis que vous l’avez choisi. Choisissez-le de nouveau avant de l’envoyer.',
      cancelUnconfirmed:
        'L’annulation n’a pas pu être confirmée : le projet a peut-être été créé. Rechargez la page pour le vérifier.',
      cancelFailed:
        'L’envoi n’a pas pu être annulé : le projet a quand même été créé. Vous pouvez le supprimer.',
      connectionLost:
        'La connexion a été coupée à la fin de l’envoi, mais le projet est en ligne. Renvoyez les fichiers pour voir les ressources externes qu’il utilise.',
      connectionLostNoPage:
        'La connexion a été coupée à la fin de l’envoi, mais les fichiers sont en place. Renvoyez les fichiers pour voir les ressources externes qu’il utilise.',
      done: 'Les fichiers sont en place.',
      doneTryIt: 'Les fichiers sont en place. Vous pouvez maintenant essayer le projet.',
      warnings: {
        title: 'L’envoi a réussi, mais ces ressources externes seront bloquées :',
        item: (file: string, url: string) => `${file} : ${url}`,
        fix: 'Ajoutez ces fichiers au projet, appelez-les par leur chemin relatif, puis envoyez-le de nouveau.',
      },
      help: {
        summary: 'Préparer le ZIP d’un projet compilé',
        steps: [
          'Construisez le projet, par exemple avec npm run build.',
          'Ouvrez le dossier produit, souvent dist ou build.',
          'Sélectionnez son contenu, pas le dossier lui-même, et compressez-le en ZIP : index.html doit être à la racine.',
        ],
        limits: (max: string) =>
          `2 000 fichiers au plus, et ${max} au plus, une fois décompressés aussi.`,
        offline:
          'Un projet jouable n’a pas accès à Internet : les bibliothèques et les polices doivent être dans le ZIP, et une API externe ne répondra pas.',
      },
      refusals: {
        missing_index: (file?: string) =>
          file
            ? `Tout est dans le dossier « ${file} » : compressez son contenu, pas le dossier lui-même.`
            : 'Il manque index.html à la racine du ZIP. Ajoutez cette page, puis recréez le ZIP.',
        too_many_files: () =>
          'Le ZIP contient plus de 2 000 fichiers. Ne gardez que le résultat de la construction, sans node_modules.',
        forbidden_file_type: (file?: string) =>
          `Ce type de fichier n’est pas accepté : « ${file} ». Retirez-le, puis recréez le ZIP.`,
        hidden_file: (file?: string) =>
          `Les fichiers cachés, dont le nom commence par un point, ne sont pas acceptés : « ${file} ». Retirez-le, puis recréez le ZIP.`,
        unsafe_path: (file?: string) =>
          `Ce chemin n’est pas autorisé : « ${file} ». Renommez-le, puis recréez le ZIP.`,
        path_too_long: (file?: string) =>
          `Ce chemin est trop long ou trop profond : « ${file} ». Raccourcissez les noms ou retirez des dossiers.`,
        symbolic_link: (file?: string) =>
          `Les liens et les fichiers spéciaux ne sont pas acceptés : « ${file} ». Remplacez-le par le fichier lui-même.`,
        encrypted_file: (file?: string) =>
          `Ce fichier est chiffré : « ${file} ». Recréez le ZIP sans mot de passe.`,
        duplicate_path: (file?: string) =>
          `Ce nom apparaît deux fois : « ${file} ». N’en gardez qu’un, puis recréez le ZIP.`,
        path_conflict: (file?: string) =>
          `Un fichier et un dossier portent le même nom : « ${file} ». Renommez l’un des deux.`,
        invalid_archive: () =>
          'Ce ZIP est illisible ou abîmé. Recréez-le, puis envoyez-le de nouveau.',
        archive_too_large: () =>
          'Le ZIP dépasse la taille permise par votre offre. Retirez ou allégez des images, des sons ou des vidéos.',
        extracted_too_large: () =>
          'Une fois décompressés, vos fichiers dépassent la taille permise par votre offre. Retirez ou allégez les plus lourds.',
        storage_limit_reached: () =>
          'Votre espace de stockage est plein : supprimez un projet ou allégez celui-ci.',
        upload_in_progress: () =>
          'Un envoi est déjà en cours. Attendez qu’il se termine, puis réessayez.',
        upload_expired: () =>
          'L’envoi a pris plus d’une heure et a été abandonné. Recommencez avec une meilleure connexion.',
      },
    },
    publishFailed: (name: string, reason: string) =>
      `La publication de « ${name} » n’a pas changé. ${reason}`,
    featureFailed: (name: string, reason: string) =>
      `La mise en avant de « ${name} » n’a pas changé. ${reason}`,
    link: {
      suspended: 'Votre portfolio est suspendu : la page de ce projet n’est pas visible.',
      hidden:
        'Projet masqué : il n’a pas de page, pas même dans l’aperçu. Publiez-le pour l’ouvrir.',
      pageHidden: 'La page Projets est masquée sur votre portfolio.',
      appearance: 'Changer les pages affichées',
      open: 'Voir la page',
      newTab: (label: string) => `${label} (nouvel onglet)`,
      preview: 'Voir l’aperçu',
      blocked:
        'Votre navigateur a bloqué le nouvel onglet. Autorisez les fenêtres pour ce site, puis réessayez.',
      failed: (reason: string) => `L’aperçu n’a pas pu s’ouvrir. ${reason}`,
    },
  },
  cvImport: {
    heading: 'Votre CV',
    intro: 'À partir de votre CV en PDF, obtenez une proposition de contenu pour votre portfolio.',
    open: 'Importer un CV',
    title: 'Importer un CV',
    description:
      'Le texte de votre PDF est lu pour vous proposer un contenu. Votre portfolio n’est pas modifié. Un seul import par heure.',
    field: 'CV en PDF',
    hint: (max: string) => `Un fichier PDF de ${max} et de 10 pages au plus.`,
    missingFile: 'Choisissez un fichier PDF.',
    notPdf: 'Ce fichier n’est pas un PDF. Exportez votre CV en PDF, puis choisissez-le.',
    empty: 'Ce fichier est vide. Choisissez le PDF de votre CV.',
    consent: (model: string) =>
      `J’accepte que le texte de mon CV soit envoyé à Cloudflare Workers AI, où le modèle ${model} le traite.`,
    consentRequired: 'Cochez cette case pour envoyer votre CV.',
    sentData:
      'Le texte est envoyé sans l’adresse e-mail et le numéro de téléphone que le serveur reconnaît. Cloudflare peut le traiter hors de l’Union européenne. Le PDF n’est pas conservé.',
    privacy: 'Lire la page de confidentialité',
    wait: 'L’analyse peut prendre jusqu’à une minute.',
    send: 'Envoyer le CV',
    upload: {
      progress: 'Envoi du CV',
      checking:
        'Analyse de votre CV… Cela peut prendre jusqu’à une minute. Gardez cette page ouverte.',
    },
    unchanged: 'Votre portfolio n’a pas été modifié.',
    cancelled: 'Envoi annulé. Votre portfolio n’a pas été modifié.',
    cancelledTooLate:
      'Vous n’attendez plus la réponse. L’analyse continue peut-être, et cet import peut compter pour l’heure en cours. Votre portfolio n’a pas été modifié.',
    sent: 'Votre CV a été analysé. La proposition est gardée 24 heures et votre portfolio n’a pas changé. Comparez-la avec votre portfolio et choisissez ce que vous gardez.',
    compare: 'Comparer et choisir',
    pendingUntil: 'Une proposition tirée de votre CV vous attend jusqu’au',
    revert: 'Revenir à la version d’avant votre import',
    close: 'Fermer',
    interrupted:
      'La connexion a été interrompue pendant l’analyse. Cet import compte peut-être pour l’heure en cours : réessayez dans une heure, ou remplissez votre portfolio à la main.',
    hourlyLimit: (delay?: string) =>
      `Un seul import de CV par heure. Réessayez ${delay ? `dans ${delay}` : 'plus tard'}, ou remplissez votre portfolio à la main.`,
    refusals: {
      cv_too_large: () => 'Ce PDF dépasse 5 Mo. Exportez une version plus légère, puis réessayez.',
      cv_too_many_pages: () =>
        'Ce PDF compte plus de 10 pages. Envoyez uniquement votre CV, puis réessayez.',
      cv_too_much_text: () =>
        'Ce PDF contient trop de texte pour un CV. Raccourcissez-le, puis réessayez.',
      unreadable_cv: () =>
        'Ce PDF ne contient pas de texte lisible. Exportez votre CV depuis votre traitement de texte, puis réessayez.',
      cv_import_quota_reached: (appName: string) =>
        `${appName} est un produit étudiant, avec un très petit budget. Le quota d’IA est atteint pour aujourd’hui : réessayez demain, ou remplissez votre portfolio à la main.`,
      cv_analysis_unavailable: () =>
        'Le service d’analyse a échoué et cet import compte quand même. Réessayez dans une heure, ou remplissez votre portfolio à la main.',
      upload_in_progress: () =>
        'Un import de CV est déjà en cours sur votre compte. Attendez qu’il se termine, puis réessayez.',
      upload_expired: () =>
        'L’envoi a pris trop de temps et a été abandonné. Réessayez avec une meilleure connexion.',
      cv_imports_disabled: () =>
        'L’import de CV n’est plus disponible. Remplissez votre portfolio à la main.',
    },
    review: {
      title: 'Comparer votre CV',
      intro:
        'Comparez la proposition avec votre portfolio, puis choisissez ce que vous remplacez ou ajoutez. Rien n’est choisi d’avance.',
      back: 'Retour à l’accueil',
      loading: 'Chargement de la proposition…',
      warning:
        'Les informations proposées peuvent être fausses ou inventées. Lisez-les avant d’appliquer, surtout celles marquées « À relire ».',
      keptUntil: 'Proposition gardée jusqu’au',
      toReview: 'À relire',
      seeksSomething:
        'Votre CV semble indiquer que vous cherchez quelque chose, mais aucune étape « Objectif » n’est proposée.',
      current: 'Actuel',
      proposed: 'Proposé',
      keep: 'Garder l’actuel',
      replace: 'Remplacer',
      none: 'Aucun contenu.',
      proposesNothing: 'Le CV ne propose rien pour cette partie.',
      keptValue: 'Rien dans le CV : la valeur actuelle est gardée.',
      languages: { fr: 'Français', en: 'Anglais' },
      copied: {
        fr: 'Copié de l’anglais : le français est la langue principale de votre portfolio.',
        en: 'Copié du français : l’anglais est la langue principale de votre portfolio.',
      },
      erased: {
        fr: 'Votre texte actuel en français sera effacé.',
        en: 'Votre texte actuel en anglais sera effacé.',
      },
      pathReplaces: 'Remplacer supprime toutes vos étapes actuelles.',
      skillsReplaces: 'Remplacer supprime toutes vos compétences actuelles.',
      placeOf: (title: string) => `Lieu de « ${title} »`,
      noPlace: 'Le CV ne donne pas de lieu.',
      missingPlaces: (titles: string[]) =>
        `Pour remplacer le parcours, saisissez un lieu valable pour : ${titles.map((title) => `« ${title} »`).join(', ')}.`,
      dateNotUnderstood: 'date non comprise',
      linksAdded: 'Les liens cochés s’ajoutent à vos liens actuels, sans en remplacer.',
      noLinks: 'Le CV ne propose aucun lien.',
      linkPresent: 'Déjà dans votre portfolio.',
      linksFull: (max: number) => `${max} liens au plus sur un portfolio : la limite est atteinte.`,
      projectsAdded: 'Les projets cochés s’ajoutent à vos projets, sans en remplacer.',
      noProjects: 'Le CV ne propose aucun projet.',
      projectsFull: (max: number) =>
        `Limite de ${max} projets de votre offre atteinte, projets masqués compris.`,
      needsAddress:
        'Sans adresse, ce projet ne peut pas être ajouté. Saisissez celle de sa démo, ou importez-le depuis GitHub.',
      demoAddress: (name: string) => `Adresse de la démo de ${name}`,
      choice: 'Votre choix',
      nothing: 'Rien n’est choisi pour le moment.',
      chooseFirst: 'Choisissez au moins une partie à remplacer, un lien ou un projet.',
      actions: {
        profile: 'Remplacer le profil',
        path: 'Remplacer le parcours',
        skills: 'Remplacer les compétences',
        links: (count: number) => `Ajouter ${count} ${count > 1 ? 'liens' : 'lien'}`,
        projects: (count: number) => `Ajouter ${projectCount(count)}`,
      },
      apply: 'Appliquer',
      applying: 'Application en cours…',
      confirmTitle: 'Appliquer ces choix ?',
      siteChanges:
        'Votre portfolio est publié : le site en ligne change aussitôt, à l’adresse',
      cancel: 'Annuler',
      unchanged: 'Rien n’a été modifié.',
      retrySafe:
        'Vos choix sont conservés. Réessayer est sans risque : rien n’est jamais ajouté deux fois.',
      projectLimit: 'La limite de projets de votre offre serait dépassée : décochez un projet.',
      linkLimit: 'Ces liens dépassent la limite de votre portfolio : décochez-en.',
      outcomes: {
        applied: 'Vos choix sont appliqués à votre portfolio.',
        restored: 'Votre portfolio est revenu à la version d’avant.',
        proposalGone:
          'Cette proposition n’est plus disponible : elle a expiré, a déjà été appliquée ou un import plus récent l’a remplacée.',
        versionGone: 'La version d’avant n’est plus disponible.',
      },
      seeHome: 'Voir l’accueil',
      expired: 'Votre proposition a expiré le',
      importAgain: 'Importer de nouveau depuis l’accueil',
      applied: 'Aucune proposition n’attend. Vous en avez appliqué une le',
      nothingToReview:
        'Il n’y a rien à relire. Une proposition disparaît une fois appliquée, ou après 24 heures.',
      previous: {
        heading: 'Version d’avant',
        appliedOn: 'Import appliqué le',
        until: 'Retour possible jusqu’au',
        effect:
          'Les parties remplacées reviennent comme avant. Les projets ajoutés par l’import sont retirés, sauf ceux qui ont reçu une vignette ou des fichiers.',
        open: 'Revenir à la version d’avant',
        title: 'Revenir à la version d’avant ?',
        lost: 'Des modifications faites depuis l’import seront perdues.',
        confirm: 'Revenir en arrière',
        restoring: 'Retour en cours…',
      },
    },
  },
  githubImport: {
    title: 'Importer depuis GitHub',
    intro:
      'Choisissez les dépôts publics de votre compte GitHub à ajouter à vos projets. Chaque projet importé est publié : vous pourrez ensuite le modifier ou le masquer.',
    back: 'Retour aux projets',
    loading: 'Chargement de vos dépôts…',
    empty:
      'Aucun dépôt public à importer. Seuls les dépôts publics dont votre compte GitHub lié est propriétaire sont listés : ni les dépôts privés, ni ceux d’une organisation.',
    addByHand: 'Ajouter un projet à la main',
    search: 'Rechercher par nom',
    noMatch: 'Aucun dépôt ne correspond à cette recherche.',
    list: 'Dépôts à importer',
    imported: 'Déjà importé',
    updated: (date: string) => `Mis à jour le ${date}`,
    truncated: 'Seuls les 500 dépôts mis à jour le plus récemment sont affichés.',
    quota: (remaining: number, max: number) =>
      `Il vous reste ${remaining} ${remaining > 1 ? 'places' : 'place'} sur les ${max} de votre offre, projets masqués compris.`,
    full: 'Limite de votre offre atteinte, projets masqués compris : supprimez un projet pour en importer un.',
    perImport: (max: number) => `${max} dépôts au plus par import.`,
    selected: (count: number, cap: number) =>
      `${count} ${count > 1 ? 'dépôts sélectionnés' : 'dépôt sélectionné'} sur ${cap}${cap > 0 && count >= cap ? ' : maximum atteint' : ''}.`,
    submit: 'Importer la sélection',
    importing: 'Import en cours…',
    interrupted: 'L’import n’est pas terminé. Les dépôts à réessayer restent sélectionnés.',
    nothingImported: 'Aucun projet n’a été importé.',
    uncertain:
      'Certains dépôts sont peut-être déjà importés. Réessayer est sans risque : un dépôt n’est jamais importé deux fois.',
    result: 'Résultat de l’import',
    statuses: { imported: 'importé', present: 'déjà présent', refused: 'refusé' },
    refused: 'Ce dépôt n’a pas pu être importé.',
    reasons: {
      'Repository not found':
        'Dépôt introuvable : privé, supprimé, bloqué ou appartenant à un autre compte.',
      'Project limit reached': 'La limite de projets de votre offre est atteinte.',
      'No GitHub account linked': 'Aucun compte GitHub n’est lié à votre compte.',
      'GitHub rate limit reached, try again later':
        'La limite de requêtes de GitHub est atteinte. Réessayez plus tard.',
      'GitHub took too long to answer': 'GitHub a mis trop de temps à répondre.',
      'GitHub is unavailable': 'GitHub est indisponible pour le moment.',
    },
  },
  appearance: {
    title: 'Apparence et publication',
    settings: {
      heading: 'Réglages',
      save: 'Enregistrer les réglages',
      reset: 'Revenir aux valeurs du modèle',
      refused:
        'Vos modifications n’ont pas été enregistrées : le serveur refuse ces réglages. Rechargez la page, puis réessayez.',
    },
    template: {
      legend: 'Modèle',
      loading: 'Chargement des modèles…',
      unavailable: 'Ce modèle n’est plus disponible. Choisissez-en un autre.',
    },
    mode: {
      label: 'Mode',
      fromTemplate: (value: string) => `Celui du modèle (${value})`,
      options: { auto: 'Automatique', light: 'Clair', dark: 'Sombre' },
    },
    fonts: {
      labels: { display: 'Police des titres', text: 'Police du texte' },
      fromTemplate: (value: string) => `Celle du modèle (${value})`,
      options: {
        urbanist: 'Urbanist',
        inter: 'Inter',
        'dm-mono': 'DM Mono',
        figtree: 'Figtree',
        'familjen-grotesk': 'Familjen Grotesk',
      },
    },
    colors: {
      legends: { light: 'Couleurs claires', dark: 'Couleurs sombres' },
      unused: 'Le mode choisi n’utilise pas ces couleurs.',
      names: {
        bg: 'Fond',
        surface: 'Fond des cartes',
        ink: 'Texte',
        muted: 'Texte secondaire',
        accent: 'Accent',
      },
      picker: (name: string) => `${name} : sélecteur de couleur`,
      reset: (name: string) => `${name} : revenir à la valeur du modèle`,
      resetShort: 'Valeur du modèle',
      invalid: 'Saisissez un code couleur de six chiffres hexadécimaux, par exemple #1a2b3c.',
    },
    contrast: {
      heading: 'Certaines couleurs se lisent mal. Vous pouvez tout de même enregistrer.',
      line: (palette: string, text: string, background: string, ratio: string) =>
        `${palette} : ${text} sur ${background}, contraste de ${ratio} pour un minimum de 4,5.`,
      color: (name: string, value: string) => `${name} (${value})`,
    },
    pages: {
      legend: 'Pages affichées',
      home: 'L’accueil est toujours visible.',
      names: { about: 'À propos', projects: 'Projets', contact: 'Contact' },
    },
    achievements: {
      label: 'Achievements',
      hint: 'Un recruteur verra une notification à chaque achievement qu’il débloque en explorant votre portfolio, et une page cachée qui les liste. L’aperçu ne les joue pas.',
    },
    publication: {
      heading: 'Publication',
      draft: 'Votre portfolio est un brouillon : personne ne peut encore le voir.',
      futureAddress: 'Sa future adresse :',
      defaultHeadline: 'Votre accroche est encore celle par défaut.',
      writeHeadline: 'Écrire la mienne',
      publish: 'Publier',
      publishing: 'Publication…',
      saveFirst:
        'Enregistrez d’abord vos réglages : la publication met en ligne les réglages enregistrés.',
      missing: 'Pour publier, il manque encore :',
      missingFields: {
        displayName: 'Votre nom affiché',
        headline: 'Votre accroche dans la langue par défaut',
      },
      published: 'Votre portfolio est en ligne à cette adresse :',
      copy: 'Copier mon lien',
      copied: 'Lien copié.',
      copyFailed: 'La copie a échoué. Sélectionnez l’adresse ci-dessus pour la copier.',
      unpublish: 'Dépublier',
      unpublishing: 'Dépublication…',
      unpublishTitle: 'Dépublier votre portfolio ?',
      unpublishWarning:
        'Ses pages, ses images et ses projets jouables cessent de répondre tout de suite. Votre contenu est conservé.',
      cancel: 'Annuler',
      confirmUnpublish: 'Dépublier le portfolio',
      suspended:
        'Votre portfolio est suspendu : personne ne peut le voir et il ne peut pas être publié.',
      suspensionReason: 'Motif :',
    },
  },
  preview: {
    heading: 'Aperçu de votre site',
    widths: 'Largeur de l’aperçu',
    devices: { desktop: 'Ordinateur', mobile: 'Téléphone' },
    frame: 'Aperçu de votre portfolio',
    reload: 'Recharger l’aperçu',
    open: 'Ouvrir en grand',
    show: 'Voir l’aperçu de mon portfolio',
    hide: 'Masquer l’aperçu',
    status: {
      draft: 'Pas encore en ligne : vous seul le voyez.',
      published: 'En ligne.',
    },
    follows: {
      saved: 'Aperçu mis à jour à chaque enregistrement.',
      unsaved: 'L’aperçu suit aussi vos réglages non enregistrés.',
    },
    updating: 'Mise à jour…',
    paused: 'Aperçu en pause : un code couleur est incomplet ou invalide.',
    expired: 'Cet aperçu a expiré. Rechargez-le pour continuer.',
    failed: 'L’aperçu n’a pas pu être mis à jour.',
    suspended: 'Aucun aperçu n’est disponible tant que votre portfolio est suspendu.',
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
    avatar: {
      heading: 'Avatar',
      currentAlt: 'Votre avatar actuel',
      previewAlt: 'Aperçu de votre nouvel avatar',
      none: 'Aucun avatar pour le moment.',
      loading: 'Chargement de votre avatar…',
      loadFailed: 'Votre avatar actuel n’a pas pu être chargé.',
      label: 'Choisir une image',
      hint: 'JPEG, PNG, WebP ou GIF, 10 Mo au plus. L’image est recadrée au carré.',
      save: 'Enregistrer',
      cancel: 'Annuler',
      ready: 'Image choisie, pas encore enregistrée.',
      saving: 'Envoi de votre avatar…',
      saved: 'Avatar enregistré.',
      empty: 'Ce fichier est vide. Choisissez une image.',
      tooHeavy: 'Cette image dépasse 10 Mo. Choisissez-en une plus légère.',
      undisplayable:
        'Votre navigateur ne peut pas afficher cette image. Choisissez une image JPEG, PNG, WebP ou GIF.',
      refused: 'Ce fichier n’est pas une image JPEG, PNG, WebP ou GIF lisible.',
      tooLarge: 'Cette image dépasse 10 Mo, 25 millions de pixels ou 16 384 pixels de côté.',
      inProgress:
        'Un envoi de votre avatar est déjà en cours. Attendez qu’il se termine, puis réessayez.',
      notSaved: 'Votre avatar n’a pas été enregistré.',
      remove: 'Retirer l’avatar',
      removeTitle: 'Retirer votre avatar ?',
      removeWarning:
        'Votre portfolio s’affichera sans avatar. Cette suppression est définitive.',
      removeConfirm: 'Retirer',
      removing: 'Retrait en cours…',
      removed: 'Avatar retiré.',
      notRemoved: 'Votre avatar n’a pas été retiré.',
    },
    identity: {
      heading: 'Informations',
      save: 'Enregistrer le profil',
      required: 'Obligatoire.',
      displayName: 'Nom affiché',
      displayNameRequired: 'Saisissez le nom à afficher.',
      headline: 'Accroche',
      headlineHint: 'Obligatoire. En une phrase, qui vous êtes et ce que vous cherchez.',
      headlineWanted:
        'Obligatoire. Remplacez le texte par défaut : en une phrase, qui vous êtes et ce que vous cherchez.',
      headlineRequired: 'L’accroche est obligatoire dans cette langue.',
      noEnglishHeadline:
        'Sans elle, votre site est proposé en français seulement, sans version anglaise.',
      bio: 'Présentation courte',
      bioHint: 'Quelques phrases pour vous présenter, sur la page d’accueil de votre site.',
      about: 'À propos',
      aboutHint:
        'Votre histoire, ce que vous aimez faire, ce que vous voulez apprendre. Si ce texte manque, la page « À propos » reprend la présentation courte.',
      englishFallback:
        'S’il manque, la version anglaise affiche le texte français. Cette version n’existe qu’avec une accroche en anglais.',
      location: 'Lieu',
      locationHint: 'Par exemple : Lyon.',
      contactEmail: 'Adresse e-mail publique',
      contactEmailHint: 'Elle est visible par les visiteurs de votre portfolio.',
      contactEmailRefused: 'Cette adresse e-mail n’est pas acceptée. Vérifiez son format.',
    },
    availability: {
      heading: 'Disponibilité',
      intro:
        'Ce que vous cherchez et à partir de quand. Rien ne s’affiche sur votre site avec « Rien pour le moment ».',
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
      intro:
        'Vos profils et vos sites : GitHub, LinkedIn, un blog… Ils s’affichent dans cet ordre.',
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
      encodedTooLong: (max: number) => `Cette adresse dépasse ${max} caractères une fois encodée.`,
      refused: 'Le serveur refuse un des liens. Vérifiez les textes et les adresses.',
    },
  },
  nextStep: {
    next: (step: string) => `Étape suivante : ${step}`,
    home: 'Revenir à l’accueil',
  },
  feedback: {
    open: 'Envoyer un retour',
    title: 'Envoyer un retour',
    description: 'Dites-nous ce qui vous bloque ou ce que vous aimeriez voir changer.',
    message: 'Votre message',
    required: 'Écrivez un message.',
    attached: 'Envoyé avec votre message et visible par les administrateurs :',
    page: 'Page concernée :',
    browser: 'Navigateur :',
    system: 'Système :',
    account: 'Votre compte :',
    submit: 'Envoyer',
    sending: 'Envoi en cours…',
    cancel: 'Annuler',
    close: 'Fermer',
    sent: 'Merci, votre message a été envoyé.',
  },
  admin: {
    title: 'Administration',
    intro: 'Les signalements envoyés sur les portfolios et leurs projets.',
    filter: 'Signalements affichés',
    filters: {
      open: 'Ouverts',
      actioned: 'Traités avec mesure',
      dismissed: 'Classés sans suite',
      all: 'Tous',
    },
    total: (total: number) => `${total} ${total > 1 ? 'signalements' : 'signalement'}`,
    loading: 'Chargement des signalements…',
    empty: 'Aucun signalement dans cette liste.',
    emptyOpen: 'Aucun signalement ouvert.',
    pagination: 'Pages des signalements',
    previous: 'Précédent',
    next: 'Suivant',
    page: (page: number, pages: number) => `Page ${page} sur ${pages}`,
    reasons: {
      phishing: 'Hameçonnage',
      malware: 'Logiciel malveillant',
      impersonation: 'Usurpation d’identité',
      illegal: 'Contenu illégal',
      other: 'Autre motif',
    },
    statuses: {
      actioned: 'Traité avec mesure',
      dismissed: 'Classé sans suite',
      open: 'Ouvert',
    },
    portfolioStatuses: { draft: 'Brouillon', published: 'Publié', suspended: 'Suspendu' },
    project: 'Projet :',
    portfolioDeleted: 'Portfolio supprimé',
    projectDeleted: 'Projet supprimé',
    targetReports: (total: number) =>
      `${total} ${total > 1 ? 'signalements' : 'signalement'} sur cette cible`,
    unknownTargetReports: 'Nombre de signalements inconnu : la cible est supprimée.',
    show: 'Voir le détail',
    hide: 'Masquer le détail',
    message: 'Message écrit par la personne qui signale',
    noMessage: 'Aucun message.',
    email: 'E-mail saisi par la personne qui signale',
    noEmail: 'Non renseigné',
    resolvedOn: 'Traité le',
    viewPortfolio: 'Voir le portfolio',
    viewProject: 'Voir la page du projet',
    notVisible: {
      draft: 'Le portfolio est en brouillon : sa page n’est pas visible du public.',
      suspended: 'Le portfolio est suspendu : sa page n’est pas visible du public.',
    },
    deletedTarget:
      'Ce portfolio a été supprimé et son pseudo a pu être repris par quelqu’un d’autre : ni lien ni suspension ne sont proposés. Le signalement peut toujours être classé.',
    dismiss: 'Classer sans suite',
    markActioned: 'Marquer comme traité',
    sending: 'Envoi en cours…',
    classified: {
      actioned: 'Signalement marqué comme traité.',
      dismissed: 'Signalement classé sans suite.',
    },
    milestones: {
      heading: 'Étapes de la bêta',
      loading: 'Chargement des étapes…',
      empty: 'Aucun compte pour le moment : rien à compter.',
      accounts: 'Inscription',
      published: 'Première publication',
      linkCopied: 'Lien partagé',
      counted: (total: number) => (total > 1 ? 'comptes' : 'compte'),
      delay: (duration: string) => `Délai médian : ${duration}`,
      noDelay: 'Aucun délai à calculer.',
      undated: (total: number) =>
        total > 1
          ? `${total} comptes publiés n’ont pas de date enregistrée : ils ne comptent pas dans le délai.`
          : `${total} compte publié n’a pas de date enregistrée : il ne compte pas dans le délai.`,
      note: '« Lien partagé » correspond à un clic sur « Copier mon lien ». Les délais sont des médianes, comptées à partir de l’inscription.',
    },
    aiUsage: {
      heading: 'Consommation de l’IA',
      loading: 'Chargement de la consommation…',
      imports: (count: string, max: string) => `Imports aujourd’hui : ${count} / ${max}`,
      neurons: (count: string, max: string) => `${count} / ${max} neurones`,
      note: 'Ces chiffres ne comptent que les appels de ce serveur, échecs compris. Les neurones d’un appel en échec peuvent être estimés. Remise à zéro à 00:00 UTC.',
    },
    feedback: {
      heading: 'Messages de retour',
      filter: 'Messages affichés',
      filters: { open: 'À traiter', resolved: 'Traités', all: 'Tous' },
      total: (total: number) => `${total} ${total > 1 ? 'messages' : 'message'}`,
      loading: 'Chargement des messages…',
      empty: 'Aucun message dans cette liste.',
      emptyOpen: 'Aucun message à traiter.',
      pagination: 'Pages des messages',
      concerned: 'Page concernée :',
      client: 'Envoyé avec :',
      resolved: 'Traité',
      resolve: 'Marquer comme traité',
      done: 'Message marqué comme traité.',
      gone: 'Ce message n’existe plus.',
    },
    handledElsewhere: (status: string) =>
      `Ce signalement avait déjà été traité ailleurs : ${status.toLowerCase()}.`,
    reportGone: 'Ce signalement n’existe plus.',
    portfolioGone: 'Ce portfolio n’existe plus.',
    reloadFailed: 'La liste n’a pas pu être rechargée.',
    retrySafe:
      'L’action a peut-être déjà été prise en compte : vous pouvez réessayer sans risque.',
    cancel: 'Annuler',
    suspend: {
      open: 'Suspendre le portfolio',
      title: (username: string) => `Suspendre le portfolio @${username} ?`,
      description: (username: string) =>
        `Les pages, les images et les projets jouables de @${username} cessent de répondre tout de suite. Son propriétaire verra le motif.`,
      reason: 'Motif de la suspension',
      required: 'Le motif est obligatoire.',
      confirm: 'Suspendre',
      own: 'Vous ne pouvez pas suspendre votre propre portfolio.',
      done: (username: string) => `Portfolio @${username} suspendu.`,
      stillOpen: 'Le signalement reste à classer.',
    },
    lift: {
      open: 'Lever la suspension',
      title: (username: string) => `Lever la suspension de @${username} ?`,
      description: (username: string) =>
        `Le portfolio de @${username} repasse en brouillon : il reste invisible tant que son propriétaire ne l’a pas publié de nouveau.`,
      confirm: 'Confirmer la levée',
      done: (username: string) =>
        `Suspension levée : le portfolio @${username} est repassé en brouillon.`,
      already: (username: string, status: string) =>
        `La suspension du portfolio @${username} avait déjà été levée. État actuel : ${status.toLowerCase()}.`,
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
        : `Trop de requêtes. Réessayez dans ${formatDelay(seconds, 'seconde')}.`,
    tooLarge: 'Le fichier envoyé est trop volumineux.',
    server: 'Le serveur rencontre un problème. Réessayez dans quelques instants.',
    unexpected: 'Une erreur inattendue s’est produite. Réessayez.',
  },
}
