import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { createPublicId } from '../../projects/public-id.js';

export const PREVIEW_LIFETIME_MS = 15 * 60 * 1000;
export const PREVIEWS_PER_ACCOUNT = 5;
export const PREVIEWS_IN_TOTAL = 1000;

export interface NewPreview {
  userId: number;
  templateSlug: string | null;
  config: Record<string, unknown> | null;
}

export interface Preview extends NewPreview {
  token: string;
  expiresAt: number;
  projectIds: Map<string, string>;
}

export interface PreviewProject {
  token: string;
  publicId: string;
}

@Injectable()
export class PreviewStore {
  private readonly previews = new Map<string, Preview>();
  private readonly projects = new Map<string, PreviewProject>();

  create(newPreview: NewPreview): Preview {
    this.sweep();
    const preview: Preview = {
      ...newPreview,
      token: randomBytes(32).toString('base64url'),
      expiresAt: Date.now() + PREVIEW_LIFETIME_MS,
      projectIds: new Map(),
    };
    this.previews.set(preview.token, preview);
    for (const token of this.tokensOf(preview.userId).slice(
      0,
      -PREVIEWS_PER_ACCOUNT,
    )) {
      this.delete(token);
    }
    for (const token of [...this.previews.keys()].slice(
      0,
      -PREVIEWS_IN_TOTAL,
    )) {
      this.delete(token);
    }
    return preview;
  }

  get(token: string): Preview | undefined {
    const preview = this.previews.get(token);
    if (preview && preview.expiresAt <= Date.now()) {
      this.delete(token);
      return undefined;
    }
    return preview;
  }

  delete(token: string): void {
    for (const temporaryId of this.previews.get(token)?.projectIds.values() ??
      []) {
      this.projects.delete(temporaryId);
    }
    this.previews.delete(token);
  }

  deleteByUser(userId: number): void {
    for (const token of this.tokensOf(userId)) {
      this.delete(token);
    }
  }

  syncProjects(
    token: string,
    publicIds: string[],
  ): ReadonlyMap<string, string> | null {
    const preview = this.get(token);
    if (!preview) {
      return null;
    }
    for (const [publicId, temporaryId] of preview.projectIds) {
      if (!publicIds.includes(publicId)) {
        this.projects.delete(temporaryId);
        preview.projectIds.delete(publicId);
      }
    }
    for (const publicId of publicIds) {
      if (!preview.projectIds.has(publicId)) {
        const temporaryId = this.createTemporaryId();
        preview.projectIds.set(publicId, temporaryId);
        this.projects.set(temporaryId, { token, publicId });
      }
    }
    return preview.projectIds;
  }

  getProject(temporaryId: string): PreviewProject | undefined {
    const project = this.projects.get(temporaryId);
    return project && this.get(project.token) ? project : undefined;
  }

  private tokensOf(userId: number): string[] {
    return [...this.previews.values()]
      .filter((preview) => preview.userId === userId)
      .map(({ token }) => token);
  }

  private sweep(): void {
    for (const token of this.previews.keys()) {
      this.get(token);
    }
  }

  private createTemporaryId(): string {
    let temporaryId = createPublicId();
    while (this.projects.has(temporaryId)) {
      temporaryId = createPublicId();
    }
    return temporaryId;
  }
}
