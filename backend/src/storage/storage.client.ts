import { Client } from 'minio';

export interface StorageSettings {
  endPoint: string;
  port: number;
  accessKey: string;
  secretKey: string;
  useSSL: boolean;
  bucket: string;
}

export function readStorageSettings(
  read: (key: string) => string | undefined,
): StorageSettings {
  return {
    endPoint: read('MINIO_ENDPOINT') ?? '127.0.0.1',
    port: Number(read('MINIO_PORT') ?? 9000),
    accessKey: read('MINIO_ACCESS_KEY') ?? '',
    secretKey: read('MINIO_SECRET_KEY') ?? '',
    useSSL: read('MINIO_USE_SSL') === 'true',
    bucket: read('MINIO_BUCKET') ?? '',
  };
}

export function createStorageClient(settings: StorageSettings): Client {
  const { endPoint, port, accessKey, secretKey, useSSL } = settings;
  return new Client({ endPoint, port, accessKey, secretKey, useSSL });
}
