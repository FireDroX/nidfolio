import type { Readable } from 'node:stream';

export interface StoredObjectStat {
  size: number;
  etag: string;
  lastModified: Date;
}

export interface StorageService {
  upload(key: string, file: Buffer, contentType: string): Promise<void>;
  uploadFile(key: string, filePath: string, contentType: string): Promise<void>;
  stat(key: string): Promise<StoredObjectStat>;
  openStream(key: string): Promise<Readable>;
  listKeys(prefix: string): Promise<string[]>;
  deleteMany(keys: string[]): Promise<void>;
}
