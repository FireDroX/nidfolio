import type { LandingMessages } from './messages.interface.js';

export const LANDING_EN: LandingMessages = {
  title: (appName) => `${appName} · Portfolios for computer science students`,
  description:
    'Build your portfolio site in a few minutes for your internship or work-study applications, with your web projects playable right on the page.',
  heading: 'Your portfolio online, with your projects playable on the page',
  intro:
    'Looking for an internship or a work-study placement in computer science? Send a single link: the recruiter discovers your background and tries your projects without installing anything.',
  sections_label: 'Sections',
  section_example: 'See an example',
  section_play: 'Playable projects',
  section_publish: 'Publish',
  section_free: 'Free',
  claim_label: 'Your future address',
  create: 'Create my portfolio',
  sign_in_note:
    'Open to everyone with a GitHub account. Your first sign-in creates your account.',
  registration_closed_note:
    'Registration is closed for now. Existing accounts can still sign in.',
  username_placeholder: 'your-username',
  example_title: (appName) => `A real portfolio made with ${appName}`,
  example_link: 'See this portfolio',
  example_hint:
    'Browse it, then switch templates: the content stays, the design changes.',
  frame_title: 'Preview of the example portfolio',
  templates_label: 'Template',
  device_label: 'Device',
  device_desktop: 'Desktop',
  device_phone: 'Phone',
  play_title: 'The recruiter plays with your project',
  play_text:
    'Upload a ZIP or pick a GitHub folder. Your web project runs on your portfolio page, full screen if needed. As on GitHub Pages, it must be 100% static. Here, it also runs without internet access.',
  play_try: 'Try it: catch the eggs in the nest.',
  game_label: 'Game: move the nest with the mouse, a finger or the arrow keys',
  game_score: 'Eggs caught: {count}',
  game_play: 'Play',
  game_pause: 'Pause',
  game_full: 'Full screen',
  import_title: 'Start from your GitHub repositories',
  import_text:
    'Tick the repositories to show. Each one becomes a project that you complete.',
  import_legend: 'Sample repositories',
  import_button: 'Import repositories',
  import_one: 'Import 1 repository',
  import_many: 'Import {count} repositories',
  import_empty: 'Your imported projects show up here.',
  import_created: 'Project created, to be completed',
  repositories: [
    { name: 'card-game', language: 'TypeScript' },
    { name: 'campus-weather', language: 'Vue' },
    { name: 'internship-tracker', language: 'PHP' },
  ],
  languages_title: 'In French and in English',
  languages_text:
    'Write your headline in both languages. The visitor picks theirs.',
  languages_label: 'Language of the sample',
  sample: {
    headline: 'Web developer looking for a work-study placement',
    intro:
      'Computer science student, I build with React and Node.js. My projects run online: try them.',
  },
  share_title: 'A link that looks the part',
  share_text:
    'In a message or on LinkedIn, your address shows a picture with your name and headline. Your dashboard counts the views of the last 30 days.',
  share_message: 'Hello, here is my portfolio:',
  share_caption: 'Sample link preview',
  steps_title: 'Online in three moves',
  steps: [
    {
      title: 'Sign in with GitHub',
      text: 'No new password to remember.',
    },
    {
      title: 'Write your headline',
      text: 'Only your name and headline are required. The rest can wait.',
    },
    {
      title: 'Publish',
      text: 'Your portfolio gets its address. Change it whenever you like.',
    },
  ],
  free_title: 'Free to start',
  free_projects: 'projects on your portfolio',
  free_unlimited: 'Unlimited',
  free_templates: 'templates, with adjustable colours and fonts',
  free_bundle: (total) => `per playable project, ${total} in total`,
  size_unit: 'MiB',
  paid_note: (templates) => {
    if (templates.length === 0) {
      return 'Higher limits are part of the Pro plan, turned on by hand.';
    }
    const subject =
      templates.length === 1
        ? `The ${templates[0]} template`
        : `The ${new Intl.ListFormat('en').format(templates)} templates`;
    return `${subject} and higher limits are part of the Pro plan, turned on by hand.`;
  },
  faq_title: 'Your questions',
  faq: [
    {
      question: 'Which projects can be played?',
      answer:
        '100% static web pages, as on GitHub Pages: HTML, CSS and JavaScript, or the output of your build. They run isolated and without internet access: no server, API or CDN. Every file must be in the project.',
    },
    {
      question: 'Do I need design skills?',
      answer: 'No. You fill in your content, the template handles the layout.',
    },
    {
      question: 'Can I get my data back or delete it?',
      answer:
        'Yes. You export an archive of your portfolio and delete your account from the dashboard.',
    },
  ],
};
