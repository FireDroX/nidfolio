import { ProjectLimitReachedException } from '../common/exceptions/projects/project-limit-reached.exception.js';
import { StorageLimitReachedException } from '../common/exceptions/projects/storage-limit-reached.exception.js';
import type { Plan } from '../plans/entities/plan.entity.js';
import type { Project } from './entities/project.entity.js';

export function assertProjectPlace(
  { maxProjects }: Plan,
  projectCount: number,
): void {
  if (maxProjects !== null && projectCount >= maxProjects) {
    throw new ProjectLimitReachedException();
  }
}

export function usedStorage(projects: Pick<Project, 'bundleBytes'>[]): number {
  return projects.reduce(
    (sum, { bundleBytes }) => sum + Number(bundleBytes),
    0,
  );
}

export function assertStorageFits(
  { maxStorageBytes }: Plan,
  otherProjects: Pick<Project, 'bundleBytes'>[],
  addedBytes: number,
): void {
  if (usedStorage(otherProjects) + addedBytes > Number(maxStorageBytes)) {
    throw new StorageLimitReachedException();
  }
}
