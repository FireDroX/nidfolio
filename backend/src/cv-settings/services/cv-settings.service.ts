import { Inject, Injectable } from '@nestjs/common';
import { InvalidCvProjectException } from '../../common/exceptions/cv-settings/invalid-cv-project.exception.js';
import type { CvOmissions } from '../../cv-documents/cv-document.interface.js';
import { CvGeneratorService } from '../../cv-documents/services/cv-generator.service.js';
import type { CvSettings } from '../../portfolios/entities/cv-settings.js';
import type { Locale } from '../../portfolios/entities/localized-text.js';
import { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import { mergeText, nullWhenEmpty } from '../../portfolios/translated-text.js';
import type { Project } from '../../projects/entities/project.entity.js';
import { ProjectsService } from '../../projects/services/projects.service.js';
import { toCvFileName } from '../cv-file-name.js';
import { readCvPhone } from '../cv-phone.js';
import { MAX_AUTOMATIC_CV_PROJECTS } from '../cv-settings.constants.js';
import type { ReplaceCvSettingsDto } from '../dto/replace-cv-settings.dto.js';
import type { CvSettingsRepository } from '../persistence/cv-settings.repository.js';

export interface CvFile {
  pdf: Buffer;
  omissions: CvOmissions;
  fileName: string;
}

const NO_SETTINGS: CvSettings = { title: null, phone: null, projects: null };

function chooseProjects(
  published: Project[],
  chosen: string[] | null,
): Project[] {
  if (chosen === null) {
    return published
      .toSorted(
        (first, second) => Number(second.featured) - Number(first.featured),
      )
      .slice(0, MAX_AUTOMATIC_CV_PROJECTS);
  }
  const byId = new Map(published.map((project) => [project.publicId, project]));
  return chosen.flatMap((publicId) => byId.get(publicId) ?? []);
}

@Injectable()
export class CvSettingsService {
  constructor(
    @Inject('CvSettingsRepository')
    private readonly settings: CvSettingsRepository,
    private readonly portfolios: PortfoliosService,
    private readonly projects: ProjectsService,
    private readonly generator: CvGeneratorService,
  ) {}

  async get(userId: number): Promise<CvSettings> {
    const { id } = await this.portfolios.getOwn(userId);
    const stored = (await this.findStored(id)) ?? NO_SETTINGS;
    if (stored.projects === null) {
      return stored;
    }
    const published = await this.findPublishedIds(id);
    return {
      ...stored,
      projects: stored.projects.filter((publicId) => published.has(publicId)),
    };
  }

  async replace(
    userId: number,
    { title, phone, projects }: ReplaceCvSettingsDto,
  ): Promise<CvSettings> {
    const { id } = await this.portfolios.getOwn(userId);
    const settings: CvSettings = {
      title: nullWhenEmpty(mergeText(null, title)),
      phone: readCvPhone(phone),
      projects,
    };
    if (projects !== null) {
      const published = await this.findPublishedIds(id);
      if (!projects.every((publicId) => published.has(publicId))) {
        throw new InvalidCvProjectException();
      }
    }
    await this.settings.save(id, settings);
    return settings;
  }

  async generate(userId: number, locale: Locale): Promise<CvFile> {
    const portfolio = await this.portfolios.getOwn(userId);
    const [content, published, stored] = await Promise.all([
      this.portfolios.getContent(portfolio.id),
      this.projects.findPublished(portfolio.id),
      this.findStored(portfolio.id),
    ]);
    const { title, phone, projects } = stored ?? NO_SETTINGS;
    const { pdf, omissions } = await this.generator.generate({
      portfolio,
      content,
      projects: chooseProjects(published, projects),
      locale,
      title,
      phone,
    });
    return { pdf, omissions, fileName: toCvFileName(portfolio) };
  }

  findStored(portfolioId: number): Promise<CvSettings | null> {
    return this.settings.find(portfolioId);
  }

  private async findPublishedIds(portfolioId: number): Promise<Set<string>> {
    const published = await this.projects.findPublished(portfolioId);
    return new Set(published.map(({ publicId }) => publicId));
  }
}
