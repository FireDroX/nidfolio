import type { Locale } from '../../portfolios/entities/localized-text.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { Project } from '../../projects/entities/project.entity.js';
import type {
  AchievementsPageContext,
  PageKey,
  SitePageKey,
} from '../interfaces/site-context.interface.js';
import { SiteContextMapper } from '../mappers/site-context.mapper.js';
import { MESSAGES } from '../messages/messages.js';
import type { PortfolioConfig, ThemeMode } from '../theme/theme.interface.js';
import {
  listAvailableAchievements,
  readFirstName,
} from './achievement-availability.js';
import {
  ACHIEVEMENT_EMOJIS,
  type AchievementKey,
} from './achievement-catalog.js';

export interface AchievementItem {
  key: AchievementKey;
  emoji: string;
  name: string;
  description: string;
}

export interface AchievementsContext {
  portfolio: string;
  page: SitePageKey | 'not_found';
  project: string | null;
  pages: PageKey[];
  projects: string[];
  first_name: string | null;
  notification_label: string;
  locked_label: string;
  items: AchievementItem[];
}

export interface AchievementsSource {
  portfolio: Portfolio;
  config: PortfolioConfig;
  mode: ThemeMode;
  projects: Project[];
  locale: Locale;
  page: AchievementsContext['page'];
  projectSlug: string | null;
}

export function toAchievementsContext({
  portfolio,
  config,
  mode,
  projects,
  locale,
  page,
  projectSlug,
}: AchievementsSource): AchievementsContext | null {
  if (!config.achievements) {
    return null;
  }
  const pages = SiteContextMapper.listVisiblePages(config);
  const slugs = pages.includes('projects')
    ? projects.map(({ slug }) => slug)
    : [];
  const firstName = readFirstName(portfolio.displayName);
  const texts = MESSAGES[locale].achievements;
  return {
    portfolio: portfolio.username,
    page,
    project: projectSlug,
    pages,
    projects: slugs,
    first_name: firstName,
    notification_label: MESSAGES[locale].achievement_found,
    locked_label: MESSAGES[locale].achievement_locked,
    items: listAvailableAchievements({
      mode,
      pageCount: pages.length,
      projectCount: slugs.length,
      firstName,
    }).map((key) => ({
      key,
      emoji: ACHIEVEMENT_EMOJIS[key],
      name: texts[key].name,
      description: texts[key].description,
    })),
  };
}

export function toAchievementsPageContext(
  { items }: AchievementsContext,
  locale: Locale,
): AchievementsPageContext {
  const texts = MESSAGES[locale].achievements;
  const cards = items
    .filter(({ key }) => key !== 'cheater')
    .map(({ key, emoji, name }) => ({
      key,
      emoji,
      name,
      hint: texts[key].hint,
    }));
  return { total: cards.length, items: cards };
}
