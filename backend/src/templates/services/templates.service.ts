import { Inject, Injectable } from '@nestjs/common';
import { UnavailableTemplateException } from '../../common/exceptions/templates/unavailable-template.exception.js';
import type { Template } from '../entities/template.entity.js';
import type { TemplateRepository } from '../persistence/template.repository.js';

const FREE_PLAN = 'free';

@Injectable()
export class TemplatesService {
  constructor(
    @Inject('TemplatesRepository')
    private readonly templates: TemplateRepository,
  ) {}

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
