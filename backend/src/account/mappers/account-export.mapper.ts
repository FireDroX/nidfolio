import path from 'node:path';
import type { CvImportVersion } from '../../cv-imports/entities/cv-import-version.entity.js';
import type { FeedbackMessage } from '../../feedback/entities/feedback-message.entity.js';
import type { CvSettings } from '../../portfolios/entities/cv-settings.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { PortfolioContent } from '../../portfolios/persistence/portfolio.repository.js';
import type { Project } from '../../projects/entities/project.entity.js';
import type { OauthAccount } from '../../users/entities/oauth-account.entity.js';
import type { User } from '../../users/entities/user.entity.js';

export interface ExportedPortfolio extends PortfolioContent {
  portfolio: Portfolio;
  projects: Project[];
  cvSettings: CvSettings | null;
}

export function toAvatarPath(key: string): string {
  return `images/avatar${path.posix.extname(key)}`;
}

export function toProjectImagePath(publicId: string, key: string): string {
  return `images/projects/${publicId}${path.posix.extname(key)}`;
}

export function toBundlePath(publicId: string): string {
  return `projects/${publicId}/`;
}

export function toAccountExport(
  exportedAt: Date,
  { email, plan, role, createdAt, termsAcceptedAt }: User,
  signInMethods: OauthAccount[],
  exported: ExportedPortfolio | null,
  feedback: FeedbackMessage[],
  previousVersion: CvImportVersion | null,
) {
  return {
    exportedAt,
    account: {
      email,
      plan,
      role,
      createdAt,
      termsAcceptedAt,
      signInMethods: signInMethods.map(
        ({ provider, providerUserId, login }) => ({
          provider,
          providerUserId,
          login,
        }),
      ),
    },
    portfolio: exported && toPortfolio(exported),
    feedback: feedback.map(
      ({ page, message, browser, system, createdAt, resolvedAt }) => ({
        page,
        message,
        browser,
        system,
        createdAt,
        resolvedAt,
      }),
    ),
    previousVersion: previousVersion && toPreviousVersion(previousVersion),
  };
}

function toPreviousVersion({
  appliedAt,
  expiresAt,
  content,
  applied,
}: CvImportVersion) {
  return {
    appliedAt,
    expiresAt,
    content,
    addedProjects: applied.projects.map(({ publicId }) => publicId),
  };
}

function toPortfolio({
  portfolio,
  links,
  pathSteps,
  skills,
  projects,
  cvSettings,
}: ExportedPortfolio) {
  const { avatarKey } = portfolio;
  return {
    username: portfolio.username,
    status: portfolio.status,
    displayName: portfolio.displayName,
    headline: portfolio.headline,
    bio: portfolio.bio,
    about: portfolio.about,
    location: portfolio.location,
    contactEmail: portfolio.contactEmail,
    defaultLocale: portfolio.defaultLocale,
    lookingFor: portfolio.lookingFor,
    availableFrom: portfolio.availableFrom,
    durationMonths: portfolio.durationMonths,
    template: portfolio.template.slug,
    config: portfolio.config,
    cvSettings,
    createdAt: portfolio.createdAt,
    updatedAt: portfolio.updatedAt,
    firstPublishedAt: portfolio.firstPublishedAt,
    linkCopiedAt: portfolio.linkCopiedAt,
    avatar: avatarKey === null ? null : toAvatarPath(avatarKey),
    links: links.map(({ kind, label, url, position }) => ({
      kind,
      label,
      url,
      position,
    })),
    pathSteps: pathSteps.map((step) => ({
      kind: step.kind,
      title: step.title,
      place: step.place,
      startedOn: step.startedOn,
      endedOn: step.endedOn,
      description: step.description,
      stack: step.stack,
      position: step.position,
    })),
    skills: skills.map(({ category, name, position }) => ({
      category,
      name,
      position,
    })),
    projects: projects.map(toProject),
  };
}

function toProject(project: Project) {
  const { publicId, imageKey, bundleKey } = project;
  return {
    publicId,
    slug: project.slug,
    source: project.source,
    name: project.name,
    description: project.description,
    type: project.type,
    stack: project.stack,
    contributors: project.contributors,
    repoUrl: project.repoUrl,
    demoUrl: project.demoUrl,
    githubRepoId: project.githubRepoId,
    published: project.published,
    featured: project.featured,
    position: project.position,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    image: imageKey === null ? null : toProjectImagePath(publicId, imageKey),
    files: bundleKey === null ? null : toBundlePath(publicId),
  };
}
