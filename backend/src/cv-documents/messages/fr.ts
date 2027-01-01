import type { LookingFor } from '../../portfolios/entities/portfolio.entity.js';
import type { CvMessages } from './messages.interface.js';

const SOUGHT: Record<LookingFor, string> = {
  internship: 'un stage',
  apprenticeship: 'une alternance',
  job: 'un emploi',
  freelance: 'des missions freelance',
};

export const CV_FR: CvMessages = {
  headings: {
    profile: 'Profil',
    experience: 'Expérience professionnelle',
    education: 'Formation',
    projects: 'Projets',
    skills: 'Compétences',
  },
  separator: ' : ',
  links: {
    linkedin: 'LinkedIn',
    github: 'GitHub',
    website: 'Site web',
    portfolio: 'Portfolio',
  },
  technologies: 'Technologies',
  today: "Aujourd'hui",
  from: (date) => `À partir de ${date}`,
  seeking: (lookingFor, months) =>
    `Recherche ${SOUGHT[lookingFor]}${months === null ? '' : ` de ${months} mois`}`,
  availableFrom: (month) =>
    ` à partir ${/^[ao]/.test(month) ? 'd’' : 'de '}${month}`,
  availableNow: ', disponible immédiatement',
};
