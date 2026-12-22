import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Template } from '../entities/template.entity.js';
import { TemplateRepository } from './template.repository.js';

@Injectable()
export class TypeOrmTemplateRepository implements TemplateRepository {
  constructor(
    @InjectRepository(Template)
    private readonly templates: Repository<Template>,
  ) {}

  findAll(): Promise<Template[]> {
    return this.templates.find({ order: { id: 'ASC' } });
  }
}
