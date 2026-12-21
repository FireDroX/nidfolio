import type { DemoPortfolio } from './demo-portfolio.interface.js';

export const STUDENT_PORTFOLIO: DemoPortfolio = {
  accountEmail: 'demo@demo.invalid',
  template: 'minimal',
  avatar: 'avatar.webp',
  profile: {
    username: 'demo',
    displayName: 'Léa Moreau',
    headline: { fr: 'Étudiante en BUT Informatique, développeuse web' },
    bio: {
      fr: 'En deuxième année à Lyon, je crée des outils simples pour la vie étudiante. Je cherche un stage de dix semaines au printemps.',
    },
    about: {
      fr: [
        'J’ai commencé par automatiser le planning du club d’escalade, et je n’ai plus arrêté.',
        'J’aime les interfaces claires, le HTML bien écrit et les projets que les gens utilisent vraiment. Au quotidien, je travaille surtout en Vue et en Python.',
        'En dehors du code, je grimpe et je tiens la buvette du ciné-club.',
      ].join('\n\n'),
    },
    location: 'Lyon',
    contactEmail: 'lea.moreau@example.com',
    defaultLocale: 'fr',
    lookingFor: 'internship',
    availableFrom: '2027-04-05',
    durationMonths: 3,
  },
  links: [
    {
      kind: 'github',
      label: 'GitHub',
      url: 'https://example.com/lea-moreau/github',
    },
    {
      kind: 'linkedin',
      label: 'LinkedIn',
      url: 'https://example.com/lea-moreau/linkedin',
    },
  ],
  pathSteps: [
    {
      kind: 'education',
      title: { fr: 'BUT Informatique' },
      place: 'IUT de Lyon',
      startedOn: '2025-09-01',
      endedOn: null,
      description: {
        fr: 'Développement web, bases de données, réseaux et gestion de projet.',
      },
      stack: [],
    },
    {
      kind: 'experience',
      title: { fr: 'Bénévole, site du ciné-club' },
      place: 'Association Pellicule, Lyon',
      startedOn: '2025-11-01',
      endedOn: '2026-06-30',
      description: {
        fr: 'Refonte du programme en ligne et des réservations, avec une formation des bénévoles à la mise à jour.',
      },
      stack: ['Vue', 'Django', 'PostgreSQL'],
    },
    {
      kind: 'next',
      title: { fr: 'Stage de développement web' },
      place: 'Lyon ou à distance',
      startedOn: '2027-04-05',
      endedOn: null,
      description: null,
      stack: [],
    },
  ],
  skills: {
    Langages: ['HTML', 'CSS', 'JavaScript', 'Python'],
    Frameworks: ['Vue', 'Django'],
    Outils: ['Git', 'PostgreSQL', 'Figma'],
  },
  projects: [
    {
      slug: 'paires',
      source: 'static',
      name: 'Paires',
      description: {
        fr: 'Un jeu de mémoire avec des symboles de code. Huit paires à retrouver en un minimum de coups, au clavier comme à la souris.\n\nLe record reste enregistré dans le navigateur.',
      },
      type: 'game',
      stack: ['HTML', 'CSS', 'JavaScript'],
      contributors: ['Léa Moreau'],
      featured: true,
      createdOn: '2026-10-12',
      image: 'paires.webp',
      bundle: 'paires',
    },
    {
      slug: 'pellicule',
      source: 'link',
      name: 'Pellicule',
      description: {
        fr: 'Le programme et les réservations d’un ciné-club de quartier. Les bénévoles ajoutent une séance en moins d’une minute.',
      },
      type: 'webapp',
      stack: ['Vue', 'Django', 'PostgreSQL'],
      contributors: ['Léa Moreau', 'Samir Haddad'],
      demoUrl: 'https://example.com/pellicule',
      featured: true,
      createdOn: '2026-05-20',
    },
    {
      slug: 'covoit-campus',
      source: 'link',
      name: 'Covoit’ Campus',
      description: {
        fr: 'Une application de covoiturage entre étudiants, réalisée à quatre en projet de semestre.',
      },
      type: 'webapp',
      stack: ['JavaScript', 'Python'],
      contributors: ['Léa Moreau', 'Inès Roche', 'Tom Girard', 'Maë Petit'],
      repoUrl: 'https://example.com/lea-moreau/covoit-campus',
      demoUrl: 'https://example.com/covoit-campus',
      createdOn: '2026-01-15',
    },
    {
      slug: 'agenda-iut',
      source: 'link',
      name: 'agenda-iut',
      description: {
        fr: 'Un script qui transforme l’emploi du temps de l’IUT en calendrier à importer dans son téléphone.',
      },
      type: 'tool',
      stack: ['Python'],
      contributors: ['Léa Moreau'],
      demoUrl: 'https://example.com/agenda-iut',
      createdOn: '2025-12-03',
    },
  ],
};
