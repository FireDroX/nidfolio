import {
  type AvailabilitySource,
  listAvailableAchievements,
  readFirstName,
} from './achievement-availability.js';
import { ACHIEVEMENT_KEYS } from './achievement-catalog.js';

const EVERYTHING: AvailabilitySource = {
  mode: 'auto',
  pageCount: 4,
  projectCount: 4,
  firstName: 'adrien',
};

describe('available achievements', () => {
  it('are the seventeen of them when nothing is impossible', () => {
    expect(ACHIEVEMENT_KEYS).toHaveLength(17);
    expect(listAvailableAchievements(EVERYTHING)).toEqual(ACHIEVEMENT_KEYS);
  });

  it.each([
    ['burning-eyes', { mode: 'dark' }, false],
    ['burning-eyes', { mode: 'light' }, false],
    ['burning-eyes', { mode: 'auto' }, true],
    ['project-hopper', { projectCount: 2 }, false],
    ['project-hopper', { projectCount: 3 }, true],
    ['the-curator', { projectCount: 3 }, false],
    ['the-curator', { projectCount: 4 }, true],
    ['explorer', { pageCount: 1 }, false],
    ['explorer', { pageCount: 2 }, true],
    ['thats-me', { firstName: null }, false],
  ] as const)('count %s with %j: %s', (key, change, isAvailable) => {
    const keys = listAvailableAchievements({ ...EVERYTHING, ...change });
    expect(keys.includes(key)).toBe(isAvailable);
  });
});

describe('first name to type', () => {
  it.each([
    ['Adrien', 'adrien'],
    ['  Léa Moreau', 'lea'],
    ['Jean-Pierre Dupont', 'jeanpierre'],
    ["N'Golo", 'ngolo'],
    ['D’Arcy', 'darcy'],
    ['Zoë', 'zoe'],
    ['Al', 'al'],
    ['J. Smith', null],
    ['X', null],
    ['李明', null],
    ['Søren', null],
    ['', null],
  ])('reads %j as %j', (displayName, expected) => {
    expect(readFirstName(displayName)).toBe(expected);
  });
});
