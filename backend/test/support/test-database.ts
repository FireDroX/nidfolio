import type { DataSource } from 'typeorm';
import dataSource from '../../src/config/data-source.js';
import { CvImportDay } from '../../src/cv-imports/entities/cv-import-day.entity.js';
import { CvImportVersion } from '../../src/cv-imports/entities/cv-import-version.entity.js';
import { CvImport } from '../../src/cv-imports/entities/cv-import.entity.js';
import { FeedbackMessage } from '../../src/feedback/entities/feedback-message.entity.js';
import { Plan } from '../../src/plans/entities/plan.entity.js';
import { DailyView } from '../../src/portfolios/entities/daily-view.entity.js';
import { Link } from '../../src/portfolios/entities/link.entity.js';
import { PathStep } from '../../src/portfolios/entities/path-step.entity.js';
import { Portfolio } from '../../src/portfolios/entities/portfolio.entity.js';
import { Skill } from '../../src/portfolios/entities/skill.entity.js';
import { Project } from '../../src/projects/entities/project.entity.js';
import { Report } from '../../src/reports/entities/report.entity.js';
import { StorageIdentity } from '../../src/storage/cleanup/entities/storage-identity.entity.js';
import { Template } from '../../src/templates/entities/template.entity.js';
import { OauthAccount } from '../../src/users/entities/oauth-account.entity.js';
import { User } from '../../src/users/entities/user.entity.js';

export function openTestDatabase(): Promise<DataSource> {
  dataSource.setOptions({
    database: process.env.DB_DATABASE,
    entities: [
      CvImport,
      CvImportDay,
      CvImportVersion,
      DailyView,
      FeedbackMessage,
      Link,
      OauthAccount,
      PathStep,
      Plan,
      Portfolio,
      Project,
      Report,
      Skill,
      StorageIdentity,
      Template,
      User,
    ],
    migrations: [],
  });
  return dataSource.initialize();
}
