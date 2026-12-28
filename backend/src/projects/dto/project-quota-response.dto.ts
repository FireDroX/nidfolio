export class ProjectQuotaResponseDto {
  maxProjects: number | null;
  maxBundleBytes: number;
  maxStorageBytes: number;
  usedStorageBytes: number;
}
