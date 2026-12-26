import type { Link } from '../entities/link.entity.js';
import type { PathStep } from '../entities/path-step.entity.js';
import type { Portfolio } from '../entities/portfolio.entity.js';
import type { Skill } from '../entities/skill.entity.js';

export interface PortfolioContent {
  links: Link[];
  pathSteps: PathStep[];
  skills: Skill[];
}

export type NewPortfolio = Pick<
  Portfolio,
  | 'userId'
  | 'username'
  | 'templateId'
  | 'status'
  | 'displayName'
  | 'headline'
  | 'defaultLocale'
  | 'config'
>;

export type ProfileChanges = Partial<
  Pick<
    Portfolio,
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
  >
>;

export type PortfolioChanges = ProfileChanges &
  Partial<
    Pick<
      Portfolio,
      | 'templateId'
      | 'config'
      | 'status'
      | 'suspensionReason'
      | 'firstPublishedAt'
      | 'firstPublicationUndated'
      | 'linkCopiedAt'
      | 'avatarKey'
    >
  >;

export type NewLink = Pick<Link, 'kind' | 'label' | 'url'>;

export type ListedPortfolio = Pick<
  Portfolio,
  'id' | 'username' | 'headline' | 'defaultLocale' | 'config'
>;

export interface PortfolioRepository {
  findPublishedByUsername(username: string): Promise<Portfolio | null>;
  findPublishedAfter(
    afterId: number,
    limit: number,
  ): Promise<ListedPortfolio[]>;
  findContent(portfolioId: number): Promise<PortfolioContent>;
  findByUserId(userId: number): Promise<Portfolio | null>;
  usernameExists(username: string): Promise<boolean>;
  create(portfolio: NewPortfolio, termsAcceptedAt: Date): Promise<void>;
  updateByUserId(
    userId: number,
    change: (portfolio: Portfolio) => PortfolioChanges,
  ): Promise<Portfolio | null>;
  updateById(
    id: number,
    change: (portfolio: Portfolio) => PortfolioChanges,
  ): Promise<Portfolio | null>;
  replaceLinks(userId: number, links: NewLink[]): Promise<Portfolio | null>;
}
