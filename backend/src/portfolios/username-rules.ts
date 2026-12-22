import {
  RESERVED_USERNAMES,
  USERNAME_PATTERN,
} from '../common/variables.global.js';

export type UsernameProblem = 'invalid' | 'reserved';

export function findUsernameProblem(username: string): UsernameProblem | null {
  if (!USERNAME_PATTERN.test(username)) {
    return 'invalid';
  }
  return RESERVED_USERNAMES.has(username) ? 'reserved' : null;
}
