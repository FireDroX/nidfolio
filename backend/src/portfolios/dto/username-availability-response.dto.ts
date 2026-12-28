import type { UsernameProblem } from '../username-rules.js';

export type UsernameStatus = UsernameProblem | 'available' | 'taken';

export class UsernameAvailabilityResponseDto {
  status: UsernameStatus;
}
