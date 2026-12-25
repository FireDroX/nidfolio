export interface ArchiveLimits {
  archiveBytes: number;
  extractedBytes: number;
  files: number;
  pathLength: number;
}

export interface ArchiveWarning {
  file: string;
  url: string;
}

export interface StoredArchive {
  key: string;
  bytes: number;
  warnings: ArchiveWarning[];
  ignored: string[];
}

export interface ExtractedFile {
  path: string;
  source: string;
  bytes: number;
}
