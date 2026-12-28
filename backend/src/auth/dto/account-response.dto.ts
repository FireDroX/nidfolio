import type { UserRole } from '../../users/entities/user.entity.js';

export class SignInMethodDto {
  provider: string;
  login: string;
}

export class AccountResponseDto {
  id: number;
  email: string;
  role: UserRole;
  plan: string;
  signInMethods: SignInMethodDto[];
}
