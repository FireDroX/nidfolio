import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Template } from '../templates/entities/template.entity.js';
import { Link } from './entities/link.entity.js';
import { PathStep } from './entities/path-step.entity.js';
import { Portfolio } from './entities/portfolio.entity.js';
import { Skill } from './entities/skill.entity.js';
import { TypeOrmPortfolioRepository } from './persistence/typeorm.portfolio.repository.js';
import { PortfoliosService } from './services/portfolios.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Portfolio, Link, PathStep, Skill, Template]),
  ],
  providers: [
    PortfoliosService,
    { provide: 'PortfoliosRepository', useClass: TypeOrmPortfolioRepository },
  ],
  exports: [PortfoliosService],
})
export class PortfoliosModule {}
