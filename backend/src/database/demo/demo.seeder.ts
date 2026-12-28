import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { lookup } from 'mime-types';
import { DataSource, EntityManager, In, Not } from 'typeorm';
import { DemoUsernameTakenException } from '../../common/exceptions/config/demo-username-taken.exception.js';
import { DEMO_ROOT } from '../../common/paths.js';
import { Link } from '../../portfolios/entities/link.entity.js';
import { PathStep } from '../../portfolios/entities/path-step.entity.js';
import { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import { Skill } from '../../portfolios/entities/skill.entity.js';
import { Project } from '../../projects/entities/project.entity.js';
import { projectFolder } from '../../projects/project-folder.js';
import { createPublicId } from '../../projects/public-id.js';
import type { StorageService } from '../../storage/services/storage.service.js';
import { Template } from '../../templates/entities/template.entity.js';
import { User } from '../../users/entities/user.entity.js';
import type { DemoPortfolio, DemoProject } from './demo-portfolio.interface.js';

interface BundleFile {
  relativePath: string;
  content: Buffer;
}

export class DemoSeeder {
  constructor(
    private readonly database: DataSource,
    private readonly storage: StorageService,
  ) {}

  async seed(demo: DemoPortfolio): Promise<void> {
    const portfolio = await this.database.transaction(async (manager) => {
      const saved = await this.savePortfolio(manager, demo);
      await this.replaceContent(manager, saved.id, demo);
      await this.saveProjects(manager, saved.id, demo);
      return saved;
    });
    await this.deleteUnusedFiles(portfolio.id);
  }

  private async savePortfolio(
    manager: EntityManager,
    demo: DemoPortfolio,
  ): Promise<Portfolio> {
    const user =
      (await manager.findOneBy(User, { email: demo.accountEmail })) ??
      (await manager.save(User, { email: demo.accountEmail }));
    const existing = await manager.findOneBy(Portfolio, {
      username: demo.profile.username,
    });
    if (existing && existing.userId !== user.id) {
      throw new DemoUsernameTakenException(demo.profile.username);
    }
    const template = await manager.findOneByOrFail(Template, {
      slug: demo.template,
    });
    const portfolio = await manager.save(Portfolio, {
      ...existing,
      ...demo.profile,
      userId: user.id,
      templateId: template.id,
      status: 'published' as const,
      config: { version: 1, ...demo.settings },
    });
    const avatarKey = demo.avatar
      ? await this.uploadImage(
          demo,
          demo.avatar,
          `portfolios/${portfolio.id}/avatar`,
        )
      : null;
    await manager.update(Portfolio, portfolio.id, { avatarKey });
    return portfolio;
  }

  private async replaceContent(
    manager: EntityManager,
    portfolioId: number,
    demo: DemoPortfolio,
  ): Promise<void> {
    for (const entity of [Link, PathStep, Skill]) {
      await manager.delete(entity, { portfolioId });
    }
    await manager.insert(
      Link,
      demo.links.map((link, position) => ({ ...link, portfolioId, position })),
    );
    await manager.insert(
      PathStep,
      demo.pathSteps.map((step, position) => ({
        ...step,
        portfolioId,
        position,
      })),
    );
    await manager.insert(
      Skill,
      Object.entries(demo.skills)
        .flatMap(([category, names]) =>
          names.map((name) => ({ category, name })),
        )
        .map((skill, position) => ({ ...skill, portfolioId, position })),
    );
  }

  private async saveProjects(
    manager: EntityManager,
    portfolioId: number,
    demo: DemoPortfolio,
  ): Promise<void> {
    await manager.delete(Project, {
      portfolioId,
      slug: Not(In(demo.projects.map(({ slug }) => slug))),
    });
    for (const [position, project] of demo.projects.entries()) {
      const existing = await manager.findOneBy(Project, {
        portfolioId,
        slug: project.slug,
      });
      const publicId = existing?.publicId ?? createPublicId();
      const folder = projectFolder(portfolioId, publicId);
      await manager.save(Project, {
        id: existing?.id,
        portfolioId,
        publicId,
        position,
        slug: project.slug,
        source: project.source,
        name: project.name,
        description: project.description,
        type: project.type,
        stack: project.stack,
        contributors: project.contributors,
        repoUrl: project.repoUrl ?? null,
        demoUrl: project.demoUrl ?? null,
        githubRepoId: project.githubRepoId ?? null,
        featured: project.featured ?? false,
        published: true,
        createdAt: new Date(`${project.createdOn}T12:00:00Z`),
        imageKey: project.image
          ? await this.uploadImage(demo, project.image, `${folder}/image`)
          : null,
        ...(await this.uploadBundle(demo, project, folder)),
      });
    }
  }

  private async uploadImage(
    demo: DemoPortfolio,
    fileName: string,
    keyPrefix: string,
  ): Promise<string> {
    const content = await readFile(
      path.join(DEMO_ROOT, demo.profile.username, 'images', fileName),
    );
    const key = `${keyPrefix}-${this.fingerprint([content])}${path.extname(fileName)}`;
    await this.storage.upload(key, content, this.contentType(fileName));
    return key;
  }

  private async uploadBundle(
    demo: DemoPortfolio,
    project: DemoProject,
    folder: string,
  ): Promise<Pick<Project, 'bundleKey' | 'bundleBytes'>> {
    if (!project.bundle) {
      return { bundleKey: null, bundleBytes: '0' };
    }
    const files = await this.readBundle(
      path.join(DEMO_ROOT, demo.profile.username, project.bundle),
    );
    const bundleKey = `${folder}/bundle-${this.fingerprint(files.map(({ content }) => content))}`;
    for (const { relativePath, content } of files) {
      await this.storage.upload(
        `${bundleKey}/${relativePath}`,
        content,
        this.contentType(relativePath),
      );
    }
    const bytes = files.reduce((sum, { content }) => sum + content.length, 0);
    return { bundleKey, bundleBytes: String(bytes) };
  }

  private async readBundle(root: string): Promise<BundleFile[]> {
    const entries = await readdir(root, {
      recursive: true,
      withFileTypes: true,
    });
    const paths = entries
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
      .map((entry) => path.join(entry.parentPath, entry.name))
      .sort();
    return Promise.all(
      paths.map(async (filePath) => ({
        relativePath: path
          .relative(root, filePath)
          .split(path.sep)
          .join(path.posix.sep),
        content: await readFile(filePath),
      })),
    );
  }

  private async deleteUnusedFiles(portfolioId: number): Promise<void> {
    const manager = this.database.manager;
    const { avatarKey } = await manager.findOneByOrFail(Portfolio, {
      id: portfolioId,
    });
    const projects = await manager.findBy(Project, { portfolioId });
    const usedKeys = new Set(
      [avatarKey, ...projects.map(({ imageKey }) => imageKey)].filter(Boolean),
    );
    const usedFolders = projects.flatMap(({ bundleKey }) =>
      bundleKey ? [`${bundleKey}/`] : [],
    );
    const stored = await this.storage.listKeys(`portfolios/${portfolioId}/`);
    await this.storage.deleteMany(
      stored.filter(
        (key) =>
          !usedKeys.has(key) &&
          !usedFolders.some((folder) => key.startsWith(folder)),
      ),
    );
  }

  private fingerprint(contents: Buffer[]): string {
    const hash = createHash('sha256');
    contents.forEach((content) => hash.update(content));
    return hash.digest('hex').slice(0, 12);
  }

  private contentType(fileName: string): string {
    return lookup(fileName) || 'application/octet-stream';
  }
}
