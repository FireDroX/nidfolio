import { Column, Entity, PrimaryColumn, Unique } from 'typeorm';

@Entity('oauth_accounts')
@Unique('uq_oauth_user_provider', ['userId', 'provider'])
export class OauthAccount {
  @PrimaryColumn({ type: 'varchar', length: 16 })
  provider: string;

  @PrimaryColumn({ name: 'provider_user_id', type: 'varchar', length: 64 })
  providerUserId: string;

  @Column({ name: 'user_id', type: 'int', unsigned: true })
  userId: number;

  @Column({ type: 'varchar', length: 64 })
  login: string;
}
