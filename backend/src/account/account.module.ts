import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { noStore } from '../auth/no-store.middleware.js';
import { CvImportsModule } from '../cv-imports/cv-imports.module.js';
import { CvSettingsModule } from '../cv-settings/cv-settings.module.js';
import { FeedbackModule } from '../feedback/feedback.module.js';
import { PortfoliosModule } from '../portfolios/portfolios.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { User } from '../users/entities/user.entity.js';
import { UsersModule } from '../users/users.module.js';
import { AccountController } from './account.controller.js';
import { TypeOrmAccountRepository } from './persistence/typeorm.account.repository.js';
import { AccountDeletionService } from './services/account-deletion.service.js';
import { AccountExportService } from './services/account-export.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([User]),
    UsersModule,
    PortfoliosModule,
    ProjectsModule,
    StorageModule,
    FeedbackModule,
    CvImportsModule,
    CvSettingsModule,
  ],
  controllers: [AccountController],
  providers: [
    AccountDeletionService,
    AccountExportService,
    { provide: 'AccountRepository', useClass: TypeOrmAccountRepository },
  ],
})
export class AccountModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(noStore).forRoutes(AccountController);
  }
}
