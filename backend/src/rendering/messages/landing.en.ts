import type { LandingMessages } from './messages.interface.js';

export const LANDING_EN: LandingMessages = {
  title: (appName) => `${appName} · Portfolios for computer science students`,
  description:
    'Build your portfolio site in a few minutes for your internship or work-study applications, with your web projects playable right on the page.',
  heading: 'Your portfolio online, with your projects playable on the page',
  intro:
    'Looking for an internship or a work-study placement in computer science? Send a single link: the recruiter discovers your background and tries your projects without installing anything.',
  create: 'Create my portfolio',
  sign_in_note:
    'Open to everyone with a GitHub account. Your first sign-in creates your account.',
  registration_closed_note:
    'Registration is closed for now. Existing accounts can still sign in.',
  username_placeholder: 'your-username',
  example_title: (appName) => `A real portfolio made with ${appName}`,
  example_link: 'See this portfolio',
  features: [
    {
      title: 'One content, several templates',
      text: 'Fill in your profile, your path and your projects once. Switch templates without typing anything again.',
    },
    {
      title: 'Projects that run',
      text: 'Your static sites and games open right on the page, isolated from the rest.',
    },
    {
      title: 'In French and in English',
      text: 'Add your texts in English if you wish. A missing text shows in your main language.',
    },
  ],
};
