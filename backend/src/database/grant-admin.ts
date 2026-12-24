import type { DataSource } from 'typeorm';
import { User } from '../users/entities/user.entity.js';

export interface GrantedAdmin {
  accountId: number;
  alreadyAdmin: boolean;
}

export async function grantAdmin(
  database: DataSource,
  email: string,
): Promise<GrantedAdmin | null> {
  const users = database.getRepository(User);
  const account = await users.findOneBy({ email });
  if (account === null) {
    return null;
  }
  const alreadyAdmin = account.role === 'admin';
  if (!alreadyAdmin) {
    await users.update(account.id, { role: 'admin' });
  }
  return { accountId: account.id, alreadyAdmin };
}
