import { contactFact, facts, list, text } from './legal-blocks.js';
import type { LegalMessages } from './messages.interface.js';

export const LEGAL_FR: LegalMessages = {
  updated_on: 'Dernière mise à jour :',
  contents_label: 'Dans cette page',
  translation_notice: null,
  not_configured: (key) => `non configuré (${key})`,
  documents: {
    legal: (details) => {
      const { appName, siteHost, publisher, host, networkProvider } = details;
      return {
        title: 'Mentions légales',
        description: `Éditeur, contact et hébergeur de ${appName}.`,
        sections: [
          {
            title: 'Éditeur',
            blocks: [
              text(
                `${appName}, accessible à l’adresse ${siteHost}, est édité à titre non professionnel par un particulier.`,
              ),
              facts(
                { label: 'Éditeur', text: publisher },
                { label: 'Directeur de la publication', text: publisher },
                contactFact(details),
              ),
            ],
          },
          {
            title: 'Hébergement',
            blocks: [
              facts({ label: 'Hébergeur', text: host }),
              ...(networkProvider
                ? [
                    text(
                      `Les échanges entre votre navigateur et le serveur passent par la société ${networkProvider}.`,
                    ),
                  ]
                : []),
            ],
          },
          {
            title: 'Propriété intellectuelle',
            blocks: [
              text(
                'Le contenu d’un portfolio (textes, images, projets) appartient à son auteur, pas à l’éditeur.',
              ),
              text(
                `Le nom ${appName}, la présentation et le code du service appartiennent à l’éditeur. Les polices et les icônes de tiers restent soumises à leurs propres licences.`,
              ),
            ],
          },
          {
            title: 'Responsabilité',
            blocks: [
              text(
                'Les portfolios et les projets sont écrits par leurs auteurs. L’éditeur retire un contenu illicite qui lui est signalé.',
              ),
            ],
          },
          {
            title: 'Signaler un contenu',
            blocks: [
              text(
                'Utilisez le lien « Signaler » en bas de chaque portfolio et de chaque projet, ou écrivez au contact ci-dessous avec l’adresse de la page et la raison du signalement.',
              ),
              facts(contactFact(details)),
            ],
          },
          {
            title: 'Liens externes',
            blocks: [
              text(
                'Les portfolios et les projets peuvent mener à d’autres sites. L’éditeur ne les contrôle pas.',
              ),
            ],
          },
        ],
      };
    },
    privacy: (details) => {
      const {
        appName,
        publisher,
        host,
        networkProvider,
        tracksErrors,
        cvImportModel,
      } = details;
      return {
        title: 'Confidentialité',
        description: `Les données que ${appName} enregistre, leur but, leur durée et vos droits.`,
        sections: [
          {
            title: 'Responsable du traitement',
            blocks: [
              text(
                `L’éditeur de ${appName} est responsable du traitement de vos données.`,
              ),
              facts(
                { label: 'Éditeur', text: publisher },
                contactFact(details),
              ),
            ],
          },
          {
            title: 'Votre compte',
            blocks: [
              text(
                'Vous vous connectez avec GitHub. Aucun mot de passe n’est créé ni enregistré. Nous enregistrons :',
              ),
              list(
                'l’adresse e-mail principale et vérifiée de votre compte GitHub, lue à votre première connexion',
                'votre identifiant numérique et votre pseudo GitHub',
                'le type de votre compte, qui fixe ses limites, et son rôle',
                'la date de création du compte',
                'la date à laquelle vous avez confirmé avoir au moins 15 ans et accepté les conditions d’utilisation, à la création de votre portfolio',
                'un numéro de session, qui sert à fermer toutes vos sessions',
              ),
              facts(
                {
                  label: 'But',
                  text: 'Vous reconnaître à la connexion, gérer votre compte et garder une trace de votre accord.',
                },
                { label: 'Durée', text: 'Jusqu’à la suppression du compte.' },
              ),
              text(
                'À la connexion, GitHub transmet votre profil et la liste de vos adresses e-mail. Seules les données ci-dessus sont enregistrées. Le jeton d’accès de GitHub n’est pas conservé.',
              ),
              text(
                'Quand vous importez des dépôts, le serveur envoie à GitHub votre identifiant numérique et lit vos dépôts publics. Seuls ceux que vous choisissez deviennent des projets.',
              ),
            ],
          },
          {
            title: 'Votre portfolio',
            blocks: [
              text('Nous enregistrons ce que vous saisissez ou envoyez :'),
              list(
                'le pseudo, le nom affiché, l’accroche, la présentation, le lieu et l’e-mail de contact',
                'la disponibilité : type de contrat recherché, date et durée',
                'les liens, le parcours et les compétences',
                'les projets : nom, adresse de la page, description, type, origine (fichiers envoyés, lien ou dépôt GitHub), taille des fichiers, technologies, contributeurs, adresses du dépôt et de la démo, identifiant du dépôt GitHub importé, dates de création et de modification',
                'les réglages : modèle, apparence, langue principale, pages affichées, projets publiés ou mis en avant et leur ordre',
                'l’état du portfolio (brouillon, publié ou suspendu), les dates de création et de modification, la date de première publication',
                'la photo de profil et les fichiers des projets, images comprises',
                'la date du premier clic sur « Copier mon lien »',
                'les réglages du CV en PDF : titre, téléphone et projets choisis',
              ),
              facts(
                {
                  label: 'But',
                  text: 'Afficher votre portfolio, fabriquer votre CV en PDF et mesurer les étapes franchies par les comptes.',
                },
                {
                  label: 'Durée',
                  text: 'Jusqu’à ce que vous supprimiez ou remplaciez l’élément, ou que vous supprimiez votre compte.',
                },
              ),
              text(
                'Ce que vous publiez est public, e-mail de contact compris si vous le renseignez. Sur le site, un brouillon n’est visible que de vous et de qui détient une adresse d’aperçu privé, valable 15 minutes.',
              ),
              text(
                'Le téléphone du CV n’apparaît que dans le CV en PDF, sur vos écrans et dans l’export de vos données. Il n’apparaît jamais sur le portfolio ni sur un aperçu privé. Le PDF est fabriqué à votre demande et n’est pas conservé.',
              ),
              text(
                'La photo de profil est redimensionnée et enregistrée sans ses métadonnées, position GPS comprise. Le fichier d’origine n’est pas conservé.',
              ),
              text(
                'Les fichiers d’un projet sont enregistrés tels que vous les envoyez, avec les métadonnées qu’ils contiennent.',
              ),
              text(
                'Demandez leur accord aux personnes avant de les nommer comme contributeurs ou de les montrer.',
              ),
              text(
                'Les dates d’inscription, de première publication et de copie du lien servent aussi à compter combien de comptes atteignent chaque étape, et en combien de temps (délai médian). L’administrateur ne voit que des totaux. Aucune donnée sur les visiteurs n’est utilisée.',
              ),
            ],
          },
          ...(cvImportModel
            ? [
                {
                  title: 'Import de CV',
                  blocks: [
                    text(
                      'Depuis le tableau de bord, vous pouvez importer votre CV en PDF pour obtenir une proposition de contenu. Rien n’est envoyé sans votre accord, demandé avant chaque import.',
                    ),
                    text(
                      'Le serveur lit le fichier PDF, puis le supprime. Le PDF n’est ni conservé ni transmis à un tiers.',
                    ),
                    text(
                      `Le texte du CV est envoyé à Cloudflare Workers AI, un service de la société Cloudflare, où le modèle ${cvImportModel} le traite. Le serveur en retire avant l’envoi l’adresse e-mail, le numéro de téléphone et les liens qu’il reconnaît. Une adresse de site écrite sans https:// ni www. peut rester dans le texte envoyé. Une coordonnée écrite de façon inhabituelle peut aussi échapper au serveur. Le reste du texte est envoyé, nom et adresse postale compris s’ils y figurent.`,
                    ),
                    text(
                      'Cloudflare indique ne pas entraîner de modèle avec ces textes et ne pas les conserver après la réponse.',
                    ),
                    text('Nous enregistrons, liés à votre compte :'),
                    list(
                      'la proposition obtenue, pour que vous puissiez l’examiner',
                      'la version d’avant : le contenu de votre portfolio juste avant l’application d’une proposition, pour que vous puissiez y revenir',
                      'la date de votre dernier import, pour appliquer la limite d’usage',
                    ),
                    facts(
                      {
                        label: 'But',
                        text: 'Remplir votre portfolio à partir de votre CV.',
                      },
                      {
                        label: 'Durée de la proposition et de la date',
                        text: '24 heures environ, ou jusqu’à l’import suivant.',
                      },
                      {
                        label: 'Durée de la version d’avant',
                        text: '7 jours, ou jusqu’à l’import suivant.',
                      },
                    ),
                    text(
                      'La suppression du compte efface aussi ces données. La proposition ne figure pas dans l’export de vos données, puisqu’elle est effacée au bout d’un jour environ.',
                    ),
                    text(
                      'Le nombre d’imports et leur consommation sont aussi comptés par jour, pour tout le service, sans lien avec vous. Ces totaux restent après la suppression du compte.',
                    ),
                  ],
                },
              ]
            : []),
          {
            title: 'Messages de retour',
            blocks: [
              text(
                'Depuis le tableau de bord, vous pouvez envoyer un message à l’éditeur. Nous enregistrons, liés à votre compte :',
              ),
              list(
                'le texte du message',
                'la page du tableau de bord concernée',
                'le navigateur, avec sa version, et le système avec lesquels il a été envoyé',
                'la date du message, son état et la date de son traitement',
              ),
              facts(
                {
                  label: 'But',
                  text: 'Comprendre ce qui vous bloque et corriger le service.',
                },
                { label: 'Durée', text: 'Jusqu’à la suppression du compte.' },
              ),
              text(
                'Seul l’administrateur lit ces messages, avec votre pseudo, si vous avez un portfolio, et votre adresse e-mail.',
              ),
            ],
          },
          {
            title: 'Modération',
            blocks: [
              text(
                'Si votre portfolio est suspendu, le motif est enregistré avec lui jusqu’à la levée de la suspension ou la suppression du compte.',
              ),
              text(
                'Chaque suspension ou levée de suspension écrit aussi une ligne dans le journal du serveur : identifiant de l’administrateur, identifiant du portfolio, date et motif. La suppression du compte n’efface pas cette ligne. Cette ligne sert à garder une trace des décisions. Elle est gardée 6 mois au plus.',
              ),
            ],
          },
          {
            title: 'Signalements',
            blocks: [
              text(
                'Toute personne peut signaler un portfolio ou un projet, sans compte. Nous enregistrons :',
              ),
              list(
                'une copie du pseudo, de l’adresse de la page et du titre du projet signalé',
                'le motif, et le message si vous en écrivez un',
                'votre adresse e-mail, si vous la donnez',
                'la date du signalement, son état et la date de son traitement',
              ),
              facts(
                {
                  label: 'But',
                  text: 'Examiner le contenu signalé et décider de la suite.',
                },
                {
                  label: 'Durée',
                  text: 'Jusqu’à 30 jours après le traitement du signalement. Un signalement ouvert est gardé jusqu’à ce qu’il soit traité.',
                },
              ),
              text(
                'L’adresse e-mail est facultative. Elle sert seulement à vous répondre au sujet de ce signalement et n’est jamais montrée à la personne signalée.',
              ),
              text(
                'Sur la page de signalement seulement, le service Turnstile de la société Cloudflare distingue les visiteurs humains des robots. Pour cela, Cloudflare traite votre adresse IP et des informations sur votre navigateur, selon sa propre politique de confidentialité.',
              ),
            ],
          },
          {
            title: 'Données techniques',
            blocks: [
              text(
                'Votre adresse IP sert à limiter le nombre de requêtes envoyées à l’application, aux portfolios et aux projets. Pour cela, elle est gardée en mémoire seulement et effacée au plus une heure environ après votre dernière requête.',
              ),
              text('Le tableau de bord tient un journal d’accès.'),
              facts(
                {
                  label: 'Pour chaque requête',
                  text: 'Adresse IP (et celles que transmet un relais), date, méthode et adresse demandée sans ce qui suit « ? », code de la réponse, taille de la réponse et identification de votre navigateur.',
                },
                {
                  label: 'But',
                  text: 'La sécurité et le diagnostic des pannes.',
                },
                {
                  label: 'Durée',
                  text: '6 mois au plus.',
                },
              ),
              text(
                'Le logiciel qui affiche les portfolios et les projets n’enregistre ni l’adresse IP ni le navigateur de leurs visiteurs.',
              ),
              text(
                'Il compte les pages vues de chaque portfolio publié : un nombre par jour, sans rien garder sur le visiteur. Ces nombres servent à montrer à l’auteur combien de fois ses pages ont été vues. Ils sont gardés jusqu’à la suppression du compte.',
              ),
              text(
                'Si les fichiers d’un projet supprimé ne peuvent pas être effacés, le journal du serveur garde l’identifiant public de ce projet, pour diagnostiquer la panne. Cette ligne est gardée 6 mois au plus.',
              ),
              text(
                'Les images de partage de votre portfolio sont gardées en mémoire seulement, jusqu’à ce que d’autres les remplacent ou que le serveur redémarre.',
              ),
              ...(networkProvider
                ? [
                    text(
                      `La société ${networkProvider} relaie toutes les connexions, y compris celles des visiteurs des portfolios et des projets. Elle traite donc leur adresse IP et les pages demandées, selon sa propre politique de confidentialité.`,
                    ),
                    text(
                      'Le journal de ce relais, sur le serveur, peut aussi contenir ces adresses IP. Il sert à la sécurité et au diagnostic des pannes, et il est gardé 6 mois au plus.',
                    ),
                  ]
                : []),
              ...(tracksErrors
                ? [
                    text(
                      'Les erreurs inattendues du serveur sont enregistrées dans Bugsink, un outil de suivi que l’éditeur héberge sur le serveur du service. Un nouveau signalement y envoie aussi son numéro et son motif, sans son message ni l’adresse e-mail de son auteur.',
                    ),
                    facts(
                      {
                        label: 'Pour chaque erreur',
                        text: 'Type et code de l’erreur, endroit du programme, modèle de l’adresse demandée sans ce qu’elle contient, date et version du service. Ni cookie, ni jeton, ni adresse e-mail, ni adresse IP, ni contenu saisi.',
                      },
                      {
                        label: 'But',
                        text: 'Corriger les pannes et traiter les signalements.',
                      },
                      {
                        label: 'Durée',
                        text: '10 000 événements au plus sont gardés. Au-delà, des événements sont effacés, les plus anciens en priorité.',
                      },
                    ),
                    text(
                      'Bugsink prévient l’éditeur sur Discord, avec le nom de l’erreur ou le numéro et le motif du signalement, sans donnée personnelle.',
                    ),
                  ]
                : []),
            ],
          },
          {
            title: 'Cookies',
            blocks: [
              text(
                'Le service dépose trois cookies, strictement nécessaires à la connexion, sur le domaine de l’application seulement. Il n’en dépose aucun sur les portfolios.',
              ),
              facts(
                {
                  label: 'accessToken',
                  text: 'Vous garde connecté. Durée : 15 minutes.',
                },
                {
                  label: 'refreshToken',
                  text: 'Renouvelle la connexion. Durée : 7 jours.',
                },
                {
                  label: 'oauthState',
                  text: 'Protège la connexion avec GitHub. Durée : 10 minutes.',
                },
              ),
              text('En HTTPS, leur nom commence par « __Host- ».'),
              text('Il n’y a ni publicité ni traceur de tiers.'),
            ],
          },
          {
            title: 'Dans votre navigateur',
            blocks: [
              text(
                'Les pages écrivent quelques informations dans le stockage de votre navigateur. La progression des achievements reste dans votre navigateur, comme les sauvegardes des projets : le service ne les envoie pas au serveur.',
              ),
              facts(
                {
                  label: 'pl-achievements:<pseudo>',
                  text: 'Pour chaque portfolio visité qui a activé les achievements : achievements débloqués, pages et projets vus, jours et nombre de visites. Le temps passé pendant la visite est gardé à part, jusqu’à la fermeture de l’onglet.',
                },
                {
                  label: 'pl-save:<identifiant>',
                  text: 'La sauvegarde d’un projet jouable. Chaque projet ne reçoit que la sienne.',
                },
                {
                  label: 'signInRedirect',
                  text: 'Sur la page de connexion, la page à rouvrir ensuite. Elle est transmise au serveur avec la demande de connexion et effacée de votre navigateur à la fermeture de l’onglet.',
                },
              ),
              text(
                'La progression et les sauvegardes restent jusqu’à ce que vous effaciez les données du site dans votre navigateur.',
              ),
            ],
          },
          {
            title: 'Destinataires',
            blocks: [
              list(
                'l’éditeur',
                `l’hébergeur du serveur : ${host}`,
                'GitHub, pour la connexion et l’import de vos dépôts publics',
                'le fournisseur de la boîte du contact, pour les e-mails que vous y envoyez',
                'Cloudflare, pour le contrôle anti-robot de la page de signalement',
                ...(cvImportModel
                  ? ['Cloudflare, pour l’analyse du texte des CV importés']
                  : []),
                ...(networkProvider
                  ? [`${networkProvider}, qui relaie les connexions`]
                  : []),
                ...(tracksErrors
                  ? [
                      'Discord, qui transmet à l’éditeur les alertes de suivi, sans donnée personnelle',
                    ]
                  : []),
                'toute personne, pour ce que vous publiez',
              ),
              text('Vos données ne sont pas vendues.'),
            ],
          },
          {
            title: 'Transferts hors de l’Union européenne',
            blocks: [
              text(
                'GitHub est une société américaine. Quand vous vous connectez ou importez des dépôts, elle peut traiter vos données aux États-Unis.',
              ),
              text(
                'Cloudflare est une société américaine. Sur la page de signalement, elle peut traiter votre adresse IP et les informations de votre navigateur aux États-Unis.',
              ),
              ...(cvImportModel
                ? [
                    text(
                      'Quand vous importez un CV, Cloudflare peut traiter son texte hors de l’Union européenne, notamment aux États-Unis.',
                    ),
                  ]
                : []),
              ...(networkProvider
                ? [
                    text(
                      `${networkProvider} peut aussi traiter hors de l’Union européenne, notamment aux États-Unis, l’adresse IP et les pages demandées de toute personne qui utilise le site.`,
                    ),
                  ]
                : []),
              text(
                'Ces transferts sont encadrés notamment par les clauses contractuelles types de la Commission européenne. La politique de confidentialité de chaque société donne le détail.',
              ),
            ],
          },
          {
            title: 'Exporter ou supprimer votre compte',
            blocks: [
              text(
                'Exporter : dans le tableau de bord, ouvrez la page « Mon compte » et choisissez « Télécharger mes données ». Vous recevez une archive ZIP avec les données du compte, vos messages de retour, le portfolio et ses fichiers. Les réglages du CV figurent avec le portfolio. Elle ne contient ni le numéro de session, ni le motif d’une suspension, ni les nombres de pages vues, ni les journaux.',
              ),
              text(
                'Supprimer : sur la même page, choisissez « Supprimer mon compte » et confirmez avec votre pseudo, ou avec votre e-mail si vous n’avez pas de portfolio. Le compte, les messages de retour, le portfolio et leurs données sont effacés de la base de données immédiatement, les fichiers juste après.',
              ),
              text(
                'Si le stockage ne répond pas à ce moment-là, des fichiers peuvent y rester, mais ils ne sont plus accessibles sur le site. Un nettoyage automatique efface ceux de plus de 24 heures, une fois l’espace de stockage reconnu comme celui du service. Tant qu’il ne l’est pas, ces fichiers restent jusqu’à ce que l’éditeur les efface. Il en va de même pour les fichiers d’un projet ou une photo que vous supprimez ou remplacez.',
              ),
            ],
          },
          {
            title: 'Sauvegardes',
            blocks: [
              text(
                'Des données supprimées peuvent rester jusqu’à 30 jours dans les sauvegardes du serveur, puis disparaissent. Ces sauvegardes viennent du serveur et servent seulement à rétablir le service après une panne.',
              ),
            ],
          },
          {
            title: 'Bases légales et droits',
            blocks: [
              facts(
                {
                  label: 'Compte et portfolio',
                  text: 'L’exécution du service que vous demandez, décrit par les conditions d’utilisation.',
                },
                {
                  label: 'Sécurité, journaux, modération et e-mails reçus',
                  text: 'L’intérêt légitime.',
                },
                {
                  label: 'Signalements et contrôle anti-robot',
                  text: 'L’intérêt légitime.',
                },
                {
                  label: 'Messages de retour',
                  text: 'L’intérêt légitime.',
                },
                ...(cvImportModel
                  ? [
                      {
                        label: 'Import de CV',
                        text: 'Votre consentement, demandé avant chaque import. Vous pouvez le retirer à tout moment, sans effet sur les envois déjà faits.',
                      },
                    ]
                  : []),
              ),
              text(
                'Vous avez des droits d’accès, de rectification, d’effacement, de portabilité, de limitation et d’opposition. Pour les exercer, écrivez au contact.',
              ),
              facts(contactFact(details)),
              text(
                'Vous pouvez aussi déposer une réclamation auprès de la CNIL (www.cnil.fr).',
              ),
              text(
                'Les e-mails envoyés au contact servent à vous répondre et à traiter les signalements. Ils sont gardés 6 mois au plus après le dernier message de l’échange.',
              ),
            ],
          },
          {
            title: 'Modifications',
            blocks: [
              text(
                'Quand ce texte change, la date affichée en haut de la page change.',
              ),
            ],
          },
        ],
      };
    },
    terms: (details) => {
      const { appName } = details;
      return {
        title: 'Conditions d’utilisation',
        description: `Les règles d’utilisation de ${appName} : contenu, signalements, suspension et fin du service.`,
        sections: [
          {
            title: 'Objet du service',
            blocks: [
              text(
                `${appName} permet de créer et de publier un portfolio, avec des projets web jouables dans la page.`,
              ),
            ],
          },
          {
            title: 'Accès',
            blocks: [
              text(
                'Il faut un compte GitHub avec une adresse e-mail vérifiée et avoir au moins 15 ans.',
              ),
              text(
                'Vous êtes responsable de votre compte et de l’exactitude des informations que vous donnez.',
              ),
            ],
          },
          {
            title: 'Votre contenu',
            blocks: [
              text(
                'Votre contenu reste le vôtre. Vous autorisez l’éditeur à le stocker, à le redimensionner et à l’afficher, uniquement pour faire fonctionner le service, jusqu’à ce que vous le supprimiez.',
              ),
              text(
                'Vous devez détenir les droits nécessaires et avoir l’accord des personnes que vous nommez ou montrez.',
              ),
            ],
          },
          {
            title: 'Contenu interdit',
            blocks: [
              text('Sont interdits :'),
              list(
                'les contenus illégaux',
                'la haine, le harcèlement et la violence',
                'tout contenu sexuel impliquant des mineurs',
                'l’hameçonnage',
                'les logiciels malveillants',
                'l’usurpation d’identité',
                'la contrefaçon',
                'les données personnelles d’autrui sans son accord',
                'le contournement de l’isolement des projets ou des limites du service',
                'toute atteinte au fonctionnement du service',
              ),
            ],
          },
          {
            title: 'Projets jouables',
            blocks: [
              text(
                'Un projet jouable s’exécute dans le navigateur du visiteur, isolé du reste du site. Son auteur en répond.',
              ),
            ],
          },
          {
            title: 'Signaler un contenu',
            blocks: [
              text(
                'Utilisez le lien « Signaler » en bas de chaque portfolio et de chaque projet, ou écrivez au contact ci-dessous avec l’adresse de la page et la raison. L’éditeur examine le signalement et décide de la suite. Les signalements abusifs ne sont pas acceptés.',
              ),
              facts(contactFact(details)),
            ],
          },
          {
            title: 'Suspension',
            blocks: [
              text(
                'Un portfolio qui ne respecte pas ces conditions peut être suspendu. Ses pages, ses images et ses projets cessent alors d’être visibles immédiatement.',
              ),
              text(
                'Vous pouvez toujours vous connecter, lire le motif, modifier votre contenu, exporter vos données et supprimer votre compte. Vous ne pouvez ni publier ni créer d’aperçu.',
              ),
              text(
                'Quand la suspension est levée, le portfolio redevient un brouillon : c’est à vous de le republier. Pour contester une suspension, écrivez au contact.',
              ),
            ],
          },
          {
            title: 'Disponibilité',
            blocks: [
              text(
                'Le service est fourni en l’état. Il peut changer, être interrompu ou s’arrêter. Gardez une copie de vos fichiers ; l’export de vos données vous y aide.',
              ),
            ],
          },
          {
            title: 'Fin',
            blocks: [
              text(
                'Vous pouvez supprimer votre compte à tout moment, depuis la page « Mon compte ».',
              ),
            ],
          },
          {
            title: 'Modification des conditions',
            blocks: [
              text(
                'Ces conditions peuvent changer. La date affichée en haut de la page indique la dernière mise à jour.',
              ),
            ],
          },
          {
            title: 'Droit applicable',
            blocks: [
              text(
                'Le droit français s’applique, sans vous priver des protections impératives dont vous bénéficiez comme consommateur.',
              ),
            ],
          },
        ],
      };
    },
  },
};
