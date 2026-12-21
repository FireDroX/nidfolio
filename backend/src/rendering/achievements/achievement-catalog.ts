export const ACHIEVEMENT_EMOJIS = {
  'hidden-page': '🕵️‍♂️',
  'very-interesting-portfolio': '⏳',
  'burning-eyes': '🔥',
  explorer: '🧭',
  copyright: '©',
  'thats-me': '👤',
  'project-hopper': '🐇',
  'the-curator': '🗂️',
  'back-for-more': '🎟️',
  'regular-visitor': '📅',
  'portfolio-enjoyer': '🔄',
  recruiter: '💼',
  nerd: '🤓',
  'konami-code': '🎮',
  'lost-page': '🧭',
  cheater: '🚫',
  'achievement-hunter': '🏆',
} as const;

export type AchievementKey = keyof typeof ACHIEVEMENT_EMOJIS;

export const ACHIEVEMENT_KEYS = Object.keys(
  ACHIEVEMENT_EMOJIS,
) as AchievementKey[];
