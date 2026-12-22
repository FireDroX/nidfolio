import type { Template } from '../entities/template.entity.js';

export interface TemplateRepository {
  findAll(): Promise<Template[]>;
}
