import { Global, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { noStore } from './no-store.middleware.js';
import { ConsumedStatesService } from './services/consumed-states.service.js';
import { GithubClient } from './services/github-client.service.js';
import { GithubRepositoriesClient } from './services/github-repositories-client.service.js';
import { RequestSessionsService } from './services/request-sessions.service.js';
import { SessionCookiesService } from './services/session-cookies.service.js';
import { SessionTokensService } from './services/session-tokens.service.js';
import { SignInService } from './services/sign-in.service.js';

@Global()
@Module({
  imports: [UsersModule, JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    ConsumedStatesService,
    GithubClient,
    GithubRepositoriesClient,
    RequestSessionsService,
    SessionCookiesService,
    SessionTokensService,
    SignInService,
  ],
  exports: [
    UsersModule,
    GithubRepositoriesClient,
    RequestSessionsService,
    SessionCookiesService,
    SessionTokensService,
  ],
})
export class AuthModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(AuthController);
  }
}
