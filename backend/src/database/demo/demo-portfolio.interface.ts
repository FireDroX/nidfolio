import type { Link } from '../../portfolios/entities/link.entity.js';
import type { PathStep } from '../../portfolios/entities/path-step.entity.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { Project } from '../../projects/entities/project.entity.js';
import type { PortfolioConfig } from '../../rendering/theme/theme.interface.js';

export type DemoProject = Pick<
  Project,
  'slug' | 'source' | 'name' | 'description' | 'type' | 'stack' | 'contributors'
> &
  Partial<
    Pick<Project, 'repoUrl' | 'demoUrl' | 'githubRepoId' | 'featured'>
  > & {
    createdOn: string;
    image?: string;
    bundle?: string;
  };

export interface DemoPortfolio {
  accountEmail: string;
  template: string;
  avatar?: string;
  settings?: Pick<PortfolioConfig, 'achievements'>;
  profile: Pick<
    Portfolio,
    | 'username'
    | 'displayName'
    | 'headline'
    | 'bio'
    | 'about'
    | 'location'
    | 'contactEmail'
    | 'defaultLocale'
    | 'lookingFor'
    | 'availableFrom'
    | 'durationMonths'
  >;
  links: Pick<Link, 'kind' | 'label' | 'url'>[];
  pathSteps: Omit<PathStep, 'id' | 'portfolioId' | 'position'>[];
  skills: Record<string, string[]>;
  projects: DemoProject[];
}
