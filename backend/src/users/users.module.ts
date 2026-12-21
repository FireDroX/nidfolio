import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OauthAccount } from './entities/oauth-account.entity.js';
import { User } from './entities/user.entity.js';
import { TypeOrmUsersRepository } from './persistence/typeorm.users.repository.js';
import { UsersService } from './services/users.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([User, OauthAccount])],
  providers: [
    UsersService,
    { provide: 'UsersRepository', useClass: TypeOrmUsersRepository },
  ],
  exports: [UsersService],
})
export class UsersModule {}
