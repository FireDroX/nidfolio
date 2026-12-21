import type { UserRole } from '../../users/entities/user.entity.js';

export class AccountResponseDto {
  id: number;
  email: string;
  role: UserRole;
  plan: string;
}
