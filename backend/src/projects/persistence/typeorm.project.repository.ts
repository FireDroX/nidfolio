import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Project } from '../entities/project.entity.js';
import { ProjectRepository } from './project.repository.js';

@Injectable()
export class TypeOrmProjectRepository implements ProjectRepository {
  constructor(
    @InjectRepository(Project)
    private readonly repository: Repository<Project>,
  ) {}

  findAll(portfolioId: number): Promise<Project[]> {
    return this.repository.find({
      where: { portfolioId },
      order: { position: 'ASC', id: 'ASC' },
    });
  }

  findPublished(portfolioId: number): Promise<Project[]> {
    return this.repository.find({
      where: { portfolioId, published: true },
      order: { position: 'ASC', id: 'ASC' },
    });
  }

  findPublishedByPublicId(publicId: string): Promise<Project | null> {
    return this.repository.findOneBy({
      publicId,
      published: true,
      portfolio: { status: 'published' },
    });
  }
}
