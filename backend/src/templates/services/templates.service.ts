import { Inject, Injectable } from '@nestjs/common';
import { UnavailableTemplateException } from '../../common/exceptions/templates/unavailable-template.exception.js';
import type { TemplateResponseDto } from '../dto/template-response.dto.js';
import type { Template } from '../entities/template.entity.js';
import type { TemplateRepository } from '../persistence/template.repository.js';
import { TemplateRegistryService } from './template-registry.service.js';

const FREE_PLAN = 'free';

@Injectable()
export class TemplatesService {
  constructor(
    @Inject('TemplatesRepository')
    private readonly templates: TemplateRepository,
    private readonly registry: TemplateRegistryService,
  ) {}

  describe({ slug, name }: Template): TemplateResponseDto {
    const { mode, colors, fonts } = this.registry.getTheme(slug);
    return { slug, name, defaults: { mode, colors, fonts } };
  }

  async findAvailable(): Promise<
    { slug: string; name: string; free: boolean }[]
  > {
    const templates = await this.templates.findAll();
    return templates
      .filter(({ available }) => available)
      .map(({ slug, name, minPlan }) => ({
        slug,
        name,
        free: minPlan === FREE_PLAN,
      }));
  }

  async findUsable(plan: string): Promise<Template[]> {
    const templates = await this.templates.findAll();
    return templates.filter(
      ({ available, minPlan }) =>
        available && (minPlan === FREE_PLAN || minPlan === plan),
    );
  }

  async getUsable(slug: string, plan: string): Promise<Template> {
    const usable = await this.findUsable(plan);
    const template = usable.find((candidate) => candidate.slug === slug);
    if (!template) {
      throw new UnavailableTemplateException();
    }
    return template;
  }
}
