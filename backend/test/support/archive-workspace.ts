import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TEMP_VARIABLES = ['TMPDIR', 'TMP', 'TEMP'];

export interface ArchiveWorkspace {
  root: string;
  temporary: string;
  write(content: Buffer): Promise<string>;
  leftovers(): Promise<string[]>;
  close(): Promise<void>;
}

export async function openArchiveWorkspace(): Promise<ArchiveWorkspace> {
  const previous = TEMP_VARIABLES.map((name) => [name, process.env[name]]);
  const root = await mkdtemp(join(tmpdir(), 'zip-spec-'));
  const temporary = join(root, 'tmp');
  await mkdir(temporary);
  TEMP_VARIABLES.forEach((name) => (process.env[name] = temporary));
  let written = 0;
  return {
    root,
    temporary,
    async write(content) {
      written += 1;
      const path = join(root, `${written}.zip`);
      await writeFile(path, content);
      return path;
    },
    leftovers: () => readdir(temporary),
    async close() {
      for (const [name, value] of previous) {
        if (value === undefined) {
          delete process.env[name!];
        } else {
          process.env[name!] = value;
        }
      }
      await rm(root, { recursive: true, force: true });
    },
  };
}
