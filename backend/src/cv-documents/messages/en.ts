import type { LookingFor } from '../../portfolios/entities/portfolio.entity.js';
import type { CvMessages } from './messages.interface.js';

const SOUGHT: Record<Exclude<LookingFor, 'internship'>, string> = {
  apprenticeship: 'a work-study placement',
  job: 'a job',
  freelance: 'freelance work',
};
const NUMBERS_TAKING_AN = [8, 11, 18];

function seeking(lookingFor: LookingFor, months: number | null): string {
  if (lookingFor === 'internship') {
    if (months === null) {
      return 'Looking for an internship';
    }
    const article = NUMBERS_TAKING_AN.includes(months) ? 'an' : 'a';
    return `Looking for ${article} ${months}-month internship`;
  }
  const duration =
    months === null ? '' : ` for ${months} month${months === 1 ? '' : 's'}`;
  return `Looking for ${SOUGHT[lookingFor]}${duration}`;
}

export const CV_EN: CvMessages = {
  headings: {
    profile: 'Profile',
    experience: 'Work experience',
    education: 'Education',
    projects: 'Projects',
    skills: 'Skills',
  },
  separator: ': ',
  links: {
    linkedin: 'LinkedIn',
    github: 'GitHub',
    website: 'Website',
    portfolio: 'Portfolio',
  },
  technologies: 'Technologies',
  today: 'Present',
  from: (date) => `From ${date}`,
  seeking,
  availableFrom: (month) => ` from ${month}`,
  availableNow: ', available immediately',
};
