import { ConfigService } from '@nestjs/config';
import { EmailTakenException } from '../../common/exceptions/auth/email-taken.exception.js';
import { EmailUnverifiedException } from '../../common/exceptions/auth/email-unverified.exception.js';
import { RegistrationClosedException } from '../../common/exceptions/auth/registration-closed.exception.js';
import { DuplicateAccountException } from '../../common/exceptions/users/duplicate-account.exception.js';
import type { User } from '../entities/user.entity.js';
import type {
  NewOauthAccount,
  UsersRepository,
} from '../persistence/users.repository.js';
import { UsersService } from './users.service.js';

class FakeUsersRepository implements UsersRepository {
  readonly users: User[] = [];
  readonly accounts: NewOauthAccount[] = [];
  readonly owners = new Map<string, User>();
  updates = 0;
  beforeCreate: () => void = () => undefined;

  add(email: string, providerUserId: string, login: string): User {
    const user = {
      id: this.users.length + 1,
      email,
      sessionVersion: 0,
    } as User;
    this.users.push(user);
    this.accounts.push({ email, provider: 'github', providerUserId, login });
    this.owners.set(providerUserId, user);
    return user;
  }

  findById(id: number) {
    return Promise.resolve(this.users.find((user) => user.id === id) ?? null);
  }

  revokeSessions(id: number, sessionVersion: number) {
    const account = this.users.find(
      (user) => user.id === id && user.sessionVersion === sessionVersion,
    );
    if (account) {
      account.sessionVersion += 1;
    }
    return Promise.resolve();
  }

  findByOauthAccount(provider: string, providerUserId: string) {
    const account = this.accounts.find(
      (entry) =>
        entry.provider === provider && entry.providerUserId === providerUserId,
    );
    return Promise.resolve(
      account
        ? { user: this.owners.get(providerUserId)!, login: account.login }
        : null,
    );
  }

  findOauthAccounts() {
    return Promise.resolve([]);
  }

  emailExists(email: string) {
    return Promise.resolve(this.users.some((user) => user.email === email));
  }

  createWithOauthAccount(account: NewOauthAccount) {
    this.beforeCreate();
    if (this.users.some((user) => user.email === account.email)) {
      return Promise.reject(new DuplicateAccountException());
    }
    return Promise.resolve(
      this.add(account.email, account.providerUserId, account.login),
    );
  }

  updateOauthLogin(_provider: string, providerUserId: string, login: string) {
    this.updates += 1;
    this.accounts.find(
      (entry) => entry.providerUserId === providerUserId,
    )!.login = login;
    return Promise.resolve();
  }
}

function serviceFor(
  repository: UsersRepository,
  registration = 'open',
): UsersService {
  return new UsersService(
    repository,
    new ConfigService({ REGISTRATION: registration }),
  );
}

describe('UsersService.signInWithGithub', () => {
  let repository: FakeUsersRepository;
  let service: UsersService;
  const identity = { id: 7, login: 'ada', verifiedEmail: 'ada@example.org' };

  beforeEach(() => {
    repository = new FakeUsersRepository();
    service = serviceFor(repository);
  });

  it('creates the account on the first sign-in', async () => {
    const account = await service.signInWithGithub(identity);
    expect(account.email).toBe('ada@example.org');
    expect(repository.accounts).toEqual([
      {
        email: 'ada@example.org',
        provider: 'github',
        providerUserId: '7',
        login: 'ada',
      },
    ]);
  });

  it('creates no account when registration is closed', async () => {
    const create = vi.spyOn(repository, 'createWithOauthAccount');
    for (const attempt of [identity, { ...identity, verifiedEmail: null }]) {
      await expect(
        serviceFor(repository, 'closed').signInWithGithub(attempt),
      ).rejects.toThrow(RegistrationClosedException);
    }
    expect(create).not.toHaveBeenCalled();
    expect(repository.users).toEqual([]);
  });

  it('still signs an account in when registration is closed', async () => {
    const known = repository.add('ada@example.org', '7', 'ada');
    const account = await serviceFor(repository, 'closed').signInWithGithub({
      ...identity,
      login: 'countess',
    });
    expect(account).toBe(known);
    expect(repository.accounts[0].login).toBe('countess');
  });

  it('finds it again by GitHub id, whatever the login and e-mail', async () => {
    const first = await service.signInWithGithub(identity);
    await service.signInWithGithub(identity);
    expect(repository.updates).toBe(0);
    const again = await service.signInWithGithub({
      id: 7,
      login: 'countess',
      verifiedEmail: null,
    });
    expect(again).toBe(first);
    expect(again.email).toBe('ada@example.org');
    expect(repository.accounts[0].login).toBe('countess');
    expect(repository.users).toHaveLength(1);
  });

  it('creates nothing without a verified e-mail', async () => {
    await expect(
      service.signInWithGithub({ ...identity, verifiedEmail: null }),
    ).rejects.toThrow(EmailUnverifiedException);
    expect(repository.users).toEqual([]);
  });

  it('never links an e-mail that belongs to another account', async () => {
    repository.add('ada@example.org', '1', 'other');
    await expect(service.signInWithGithub(identity)).rejects.toThrow(
      EmailTakenException,
    );
    expect(repository.users).toHaveLength(1);
    expect(repository.accounts).toHaveLength(1);
  });

  it('returns the account a concurrent sign-in has just created', async () => {
    let created: User | undefined;
    repository.beforeCreate = () => {
      created = repository.add('ada@example.org', '7', 'ada');
    };
    expect(await service.signInWithGithub(identity)).toBe(created);
    expect(repository.users).toHaveLength(1);
  });

  it('does so too when it is created before the e-mail check', async () => {
    const emailExists = repository.emailExists.bind(repository);
    repository.emailExists = (email) => {
      repository.add('ada@example.org', '7', 'ada');
      return emailExists(email);
    };
    expect(await service.signInWithGithub(identity)).toBe(repository.users[0]);
    expect(repository.users).toHaveLength(1);
  });

  it('refuses when a concurrent sign-in took the e-mail', async () => {
    repository.beforeCreate = () => {
      repository.add('ada@example.org', '1', 'other');
    };
    await expect(service.signInWithGithub(identity)).rejects.toThrow(
      EmailTakenException,
    );
  });

  it('lets other failures through', async () => {
    repository.beforeCreate = () => {
      throw new Error('connection lost');
    };
    await expect(service.signInWithGithub(identity)).rejects.toThrow(
      'connection lost',
    );
  });
});

describe('UsersService sessions', () => {
  let repository: FakeUsersRepository;
  let service: UsersService;
  let account: User;

  beforeEach(() => {
    repository = new FakeUsersRepository();
    service = serviceFor(repository);
    account = repository.add('ada@example.org', '7', 'ada');
  });

  it('returns the account of a current session', async () => {
    expect(await service.findBySession(account.id, 0)).toBe(account);
  });

  it('returns nothing for another version or a missing account', async () => {
    expect(await service.findBySession(account.id, 1)).toBeNull();
    expect(await service.findBySession(account.id + 1, 0)).toBeNull();
  });

  it('refuses a revoked version', async () => {
    await service.revokeSessions(account.id, 0);
    expect(await service.findBySession(account.id, 0)).toBeNull();
    expect(await service.findBySession(account.id, 1)).toBe(account);
  });

  it('does not turn a database failure into a revoked session', async () => {
    const failure = new Error('connection lost');
    repository.findById = () => Promise.reject(failure);
    await expect(service.findBySession(account.id, 0)).rejects.toBe(failure);
  });
});
