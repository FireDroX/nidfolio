import type { ThemeMode } from '../theme/theme.interface.js';
import {
  ACHIEVEMENT_KEYS,
  type AchievementKey,
} from './achievement-catalog.js';

const TYPABLE_NAME = /^[a-z0-9]{2,}$/;

export interface AvailabilitySource {
  mode: ThemeMode;
  pageCount: number;
  projectCount: number;
  firstName: string | null;
}

export function readFirstName(displayName: string): string | null {
  const [word = ''] = displayName.trim().split(/\s+/);
  const name = word
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’-]/g, '');
  return TYPABLE_NAME.test(name) ? name : null;
}

export function listAvailableAchievements({
  mode,
  pageCount,
  projectCount,
  firstName,
}: AvailabilitySource): AchievementKey[] {
  const conditions: Partial<Record<AchievementKey, boolean>> = {
    'burning-eyes': mode === 'auto',
    explorer: pageCount >= 2,
    'thats-me': firstName !== null,
    'project-hopper': projectCount >= 3,
    'the-curator': projectCount >= 4,
  };
  return ACHIEVEMENT_KEYS.filter((key) => conditions[key] ?? true);
}
