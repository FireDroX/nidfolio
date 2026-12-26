import { Logger } from '@nestjs/common';
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { type Entry, ZipFile } from 'yauzl';
import {
  type ArchiveWorkspace,
  openArchiveWorkspace,
} from '../../../test/support/archive-workspace.js';
import { MemoryStorage } from '../../../test/support/memory-storage.js';
import {
  buildZip,
  extraField,
  type ZipEntrySpec,
  zeroBomb,
} from '../../../test/support/zip-builder.js';
import {
  extraFields,
  INDEX,
  TRAPPED,
  type TrappedArchive,
  withIndex,
} from '../../../test/support/trapped-archives.js';
import { ArchiveException } from '../../common/exceptions/archives/archive.exception.js';
import { StorageUnavailableException } from '../../common/exceptions/storage/storage-unavailable.exception.js';
import { ALLOWED_EXTENSIONS } from '../allowed-extensions.js';
import { ArchivePaths } from '../archive-paths.js';
import { extractArchive } from '../archive-reader.js';
import type { ArchiveLimits } from '../archives.interface.js';
import { ArchivesService } from './archives.service.js';

vi.mock('node:fs/promises', { spy: true });

const LIMITS: ArchiveLimits = {
  archiveBytes: 5 * 1024 * 1024,
  extractedBytes: 10 * 1024 * 1024,
  files: 100,
  pathLength: 200,
};

describe('ArchivesService', () => {
  let workspace: ArchiveWorkspace;
  let storage: MemoryStorage;
  let service: ArchivesService;

  beforeEach(async () => {
    workspace = await openArchiveWorkspace();
    storage = new MemoryStorage();
    service = new ArchivesService(storage);
    expect(tmpdir()).toBe(workspace.temporary);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await workspace.close();
  });

  async function store(zip: Buffer, limits: Partial<ArchiveLimits> = {}) {
    const path = await workspace.write(zip);
    return service.store(path, 'projects/1', { ...LIMITS, ...limits });
  }

  async function expectRefused(
    zip: Buffer,
    code: string,
    file: string | null = null,
    limits: Partial<ArchiveLimits> = {},
  ): Promise<ArchiveException> {
    const error: unknown = await store(zip, limits).then(
      () => null,
      (reason: unknown) => reason,
    );
    expect(error).toBeInstanceOf(ArchiveException);
    const refusal = error as ArchiveException;
    expect({ code: refusal.code, file: refusal.file }).toEqual({ code, file });
    if (file !== null) {
      expect(refusal.message).toContain(file);
    }
    expect(storage.objects.size).toBe(0);
    expect(await workspace.leftovers()).toEqual([]);
    return refusal;
  }

  function expectTrapped({ zip, code, file }: TrappedArchive) {
    return expectRefused(zip, code, file);
  }

  function storedNames(key: string): string[] {
    return [...storage.objects.keys()].map((name) =>
      name.slice(key.length + 1),
    );
  }

  describe('a valid archive', () => {
    it('stores every file with its type under a new random folder', async () => {
      const zip = buildZip([
        INDEX,
        { name: 'css/' },
        { name: 'css/style.css', content: 'body {}', method: 0 },
        { name: 'js/game.js', content: 'let score = 0;' },
        { name: 'game.wasm', content: Buffer.from([0, 97, 115, 109]) },
        { name: 'empty.css' },
      ]);
      const first = await store(zip);
      expect(first.key).toMatch(/^projects\/1\/bundle-[0-9a-f]{32}$/);
      expect(storedNames(first.key)).toEqual([
        'index.html',
        'css/style.css',
        'js/game.js',
        'game.wasm',
        'empty.css',
      ]);
      expect(
        [...storage.objects.values()].map(({ contentType }) => contentType),
      ).toEqual([
        'text/html; charset=utf-8',
        'text/css; charset=utf-8',
        'text/javascript; charset=utf-8',
        'application/wasm',
        'text/css; charset=utf-8',
      ]);
      expect(
        storage.objects.get(`${first.key}/js/game.js`)?.content.toString(),
      ).toBe('let score = 0;');
      expect(first.bytes).toBe(INDEX.content!.length + 7 + 14 + 4);
      expect(first.warnings).toEqual([]);
      expect(await workspace.leftovers()).toEqual([]);

      const second = await store(zip);
      expect(second.key).not.toBe(first.key);
    });

    it('works in a temporary folder with generated file names', async () => {
      await store(withIndex({ name: 'a/b/c.js', content: 'x' }));
      expect(storage.sources).toHaveLength(2);
      const directory = dirname(storage.sources[0]);
      expect(directory.startsWith(join(workspace.temporary, 'archive-'))).toBe(
        true,
      );
      expect(storage.sources).toEqual([
        join(directory, '0'),
        join(directory, '1'),
      ]);
      expect(await workspace.leftovers()).toEqual([]);
    });

    it('accepts every extension of the list, whatever its case', async () => {
      const names = [...ALLOWED_EXTENSIONS].map(
        (extension) => `assets/file.${extension}`,
      );
      const { key } = await store(
        withIndex(...names.map((name) => ({ name, content: 'x' })), {
          name: 'PHOTO.PNG',
          content: 'x',
        }),
      );
      expect(storedNames(key)).toEqual(['index.html', ...names, 'PHOTO.PNG']);
    });

    it('ignores the files added by macOS', async () => {
      const { key } = await store(
        withIndex(
          { name: '__MACOSX/' },
          { name: '__MACOSX/._index.html', content: 'x' },
          { name: '.DS_Store', content: 'x' },
          { name: 'img/.DS_Store', content: 'x' },
          { name: 'img/a.png', content: 'x' },
        ),
      );
      expect(storedNames(key)).toEqual(['index.html', 'img/a.png']);
    });

    it('reads UTF-8 names without the flag and cp437 names', async () => {
      const { key } = await store(
        withIndex(
          { name: Buffer.from('été.txt'.normalize('NFD')), flags: 0 },
          {
            name: Buffer.from([0x63, 0x61, 0x66, 0x82, 0x2e, 0x6a, 0x73]),
            flags: 0,
          },
        ),
      );
      expect(storedNames(key)).toEqual(['index.html', 'été.txt', 'café.js']);
    });

    it('returns the external addresses as warnings', async () => {
      const { warnings } = await store(
        buildZip([
          {
            name: 'index.html',
            content:
              '<script src="https://cdn.example/lib.js"></script><a href="https://example.com">x</a>',
          },
          {
            name: 'style.CSS',
            content: 'body { background: url(//cdn.example/a.png) }',
          },
          { name: 'game.js', content: 'fetch("https://api.example")' },
        ]),
      );
      expect(warnings).toEqual([
        { file: 'index.html', url: 'https://cdn.example/lib.js' },
        { file: 'style.CSS', url: '//cdn.example/a.png' },
      ]);
    });

    it('returns at most 100 warnings and scans the first 2 MiB', async () => {
      const images = Array.from(
        { length: 80 },
        (_, index) => `<img src="https://cdn.example/${index}.png">`,
      ).join('');
      const late = `${' '.repeat(2 * 1024 * 1024)}<img src="https://late.example/a.png">`;
      const { warnings } = await store(
        buildZip([
          { name: 'index.html', content: late },
          { name: 'a.html', content: images },
          { name: 'b.html', content: images },
        ]),
      );
      expect(warnings).toHaveLength(100);
      expect(warnings.some(({ url }) => url.includes('late'))).toBe(false);
    });

    it('survives a page with a huge number of addresses', async () => {
      const content = Array.from(
        { length: 150_000 },
        (_, index) => `url(//a/${index})`,
      ).join('');
      const { warnings } = await store(
        buildZip([INDEX, { name: 'style.css', content }]),
      );
      expect(warnings).toHaveLength(100);
    });

    it('accepts an archive exactly at the limits', async () => {
      const zip = withIndex({ name: 'a.txt', content: 'x'.repeat(100) });
      await expect(
        store(zip, {
          archiveBytes: zip.length,
          extractedBytes: INDEX.content!.length + 100,
          files: 2,
          pathLength: 'index.html'.length,
        }),
      ).resolves.toBeDefined();
    });
  });

  describe('paths', () => {
    it.each([...TRAPPED.unsafePaths, ...TRAPPED.hiddenFiles])(
      'refuses $name',
      async (trapped) => {
        await expectTrapped(trapped);
      },
    );

    it.each(TRAPPED.controlCharacters)(
      'refuses $name and does not repeat them',
      async (trapped) => {
        await expectTrapped(trapped);
      },
    );

    it.each([...TRAPPED.emptyName, ...TRAPPED.longNames])(
      'refuses $name',
      async (trapped) => {
        await expectTrapped(trapped);
      },
    );

    it('refuses a path over the length limit', async () => {
      const name = `${'é'.repeat(30)}.txt`;
      await expectRefused(
        withIndex({ name, content: 'x' }),
        'path_too_long',
        name,
        { pathLength: 63 },
      );
    });

    it('accepts 32 folders', async () => {
      const name = `${'a/'.repeat(32)}b.txt`;
      await expect(
        store(withIndex({ name, content: 'x' })),
      ).resolves.toBeDefined();
    });
  });

  describe('entry types', () => {
    it.each([...TRAPPED.entryTypes, ...TRAPPED.encrypted])(
      'refuses $name',
      async (trapped) => {
        await expectTrapped(trapped);
      },
    );

    it('accepts entries without a type', async () => {
      await expect(
        store(buildZip([{ ...INDEX, mode: 0 }])),
      ).resolves.toBeDefined();
    });
  });

  describe('names used twice', () => {
    it.each([...TRAPPED.duplicates, ...TRAPPED.conflicts])(
      'refuses $name',
      async (trapped) => {
        await expectTrapped(trapped);
      },
    );

    it('accepts a folder declared after its files', async () => {
      await expect(
        store(withIndex({ name: 'img/a.png' }, { name: 'img/' })),
      ).resolves.toBeDefined();
    });
  });

  describe('file types', () => {
    it('allows exactly the extensions of the specification', () => {
      const specified = [
        'html htm css js mjs map',
        'png jpg jpeg gif webp avif apng svg ico bmp',
        'mp3 ogg oga opus wav m4a aac flac weba mid',
        'mp4 m4v webm ogv mov',
        'woff woff2 ttf otf eot',
        'json geojson webmanifest xml txt md csv tsv yaml yml vtt srt',
        'wasm',
        'bin data mem pck unityweb glb gltf obj mtl hdr ktx2 fnt atlas tmx tmj tsj glsl vert frag wgsl',
      ].flatMap((group) => group.split(' '));
      expect(ALLOWED_EXTENSIONS).toEqual(new Set(specified));
    });

    it.each(TRAPPED.forbiddenTypes)('refuses $name', async (trapped) => {
      await expectTrapped(trapped);
    });
  });

  describe('index.html', () => {
    it.each(TRAPPED.missingIndex)('is required with $name', async (trapped) => {
      const error = await expectTrapped(trapped);
      expect(error.message).not.toContain('folder');
    });

    it.each(TRAPPED.singleFolder)('explains $name', async (trapped) => {
      const error = await expectTrapped(trapped);
      expect(error.message).toContain('not the folder itself');
    });
  });

  describe('limits', () => {
    it('refuses an archive over the size limit before reading it', async () => {
      await expectRefused(Buffer.alloc(2048), 'archive_too_large', null, {
        archiveBytes: 2047,
      });
    });

    it('counts the unpacked size of all files together', async () => {
      const entries = ['a.txt', 'b.txt', 'c.txt'].map((name) => ({
        name,
        content: 'x'.repeat(400),
      }));
      await expectRefused(withIndex(...entries), 'extracted_too_large', null, {
        extractedBytes: 1000,
      });
    });

    it('counts the size of stored files too', async () => {
      await expectRefused(
        withIndex({ name: 'a.txt', content: 'x'.repeat(400), method: 0 }),
        'extracted_too_large',
        null,
        { extractedBytes: 300 },
      );
    });

    it('does not believe a small announced size', async () => {
      const entry = {
        name: 'a.txt',
        content: 'x'.repeat(5000),
        uncompressedSize: 1,
      };
      await expectRefused(withIndex(entry), 'extracted_too_large', null, {
        extractedBytes: 1000,
      });
    });

    it.each(TRAPPED.lyingSizes)('refuses $name', async (trapped) => {
      await expectTrapped(trapped);
    });

    it('refuses too many files', async () => {
      await expectRefused(
        withIndex({ name: 'a.txt' }, { name: 'b.txt' }),
        'too_many_files',
        null,
        { files: 2 },
      );
    });

    it('refuses too many entries, folders included', async () => {
      const folders = Array.from({ length: 8 }, (_, index) => ({
        name: `folder-${index}/`,
      }));
      await expectRefused(withIndex(...folders), 'too_many_files', null, {
        files: 2,
      });
    });

    it.each(TRAPPED.announcedEntries)('refuses $name', async (trapped) => {
      await expectTrapped(trapped);
    });
  });

  describe('damaged or hostile archives', () => {
    it.each([...TRAPPED.damaged, ...TRAPPED.sharedData])(
      'refuses $name',
      async (trapped) => {
        await expectTrapped(trapped);
      },
    );

    it.each(TRAPPED.hugeOffset)('survives $name', async (trapped) => {
      expect(trapped.zip).toHaveLength(98);
      await expectTrapped(trapped);
    });

    it('resolves or refuses a few hundred mutated archives', async () => {
      const base = buildZip(
        [
          INDEX,
          { name: 'img/' },
          { name: 'img/a.png', content: 'p'.repeat(300) },
          { name: 'b.js', content: 'let b;', method: 0 },
          { name: 'c/d/e.css', content: 'a { }'.repeat(50) },
        ],
        { zip64EntryCount: 5n },
      );
      let seed = 41;
      const random = (bound: number): number => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return Math.floor((seed / 0x100000000) * bound);
      };
      const path = await workspace.write(base);
      const outcomes = { stored: 0, refused: 0 };
      for (let round = 0; round < 600; round += 1) {
        const mutated = Buffer.from(
          round % 10 === 0 ? base.subarray(0, random(base.length)) : base,
        );
        for (
          let change = random(6);
          change >= 0 && mutated.length > 4;
          change -= 1
        ) {
          const at = random(mutated.length - 4);
          if (random(3) === 0) {
            mutated.writeUInt32LE(
              random(2) === 0 ? 0xffffffff : random(2 ** 31),
              at,
            );
          } else {
            mutated.writeUInt8(random(256), at);
          }
        }
        await writeFile(path, mutated);
        try {
          await service.store(path, 'projects/1', LIMITS);
          outcomes.stored += 1;
        } catch (error) {
          expect(error).toBeInstanceOf(ArchiveException);
          outcomes.refused += 1;
        }
      }
      expect(outcomes.stored + outcomes.refused).toBe(600);
      expect(outcomes.refused).toBeGreaterThan(300);
      expect(await workspace.leftovers()).toEqual([]);
    }, 20000);
  });

  describe('entry metadata', () => {
    it.each(TRAPPED.oversizedMetadata)('refuses $name', async (trapped) => {
      await expectTrapped(trapped);
    });

    it('accepts metadata up to the limit', async () => {
      const zip = withIndex({
        name: 'a.txt',
        extra: extraFields(1024),
        comment: Buffer.alloc(1024, 'c'),
      });
      await expect(store(zip)).resolves.toMatchObject({ warnings: [] });
    });

    it.each([
      [
        'zip(1) and macOS',
        [
          extraField(0x5455, Buffer.alloc(5)),
          extraField(0x7875, Buffer.alloc(11)),
        ],
      ],
      ['Windows and 7-Zip', [extraField(0x000a, Buffer.alloc(32))]],
    ])('accepts the metadata written by %s', async (_, extras) => {
      const zip = withIndex({ name: 'a.txt', extra: Buffer.concat(extras) });
      await expect(store(zip)).resolves.toMatchObject({ warnings: [] });
    });

    it('releases the parsed entries before extracting', async () => {
      setFlagsFromString('--expose-gc');
      const collect = runInNewContext('gc') as () => void;
      const parsed: WeakRef<object>[] = [];
      const original = Object.getOwnPropertyDescriptor(
        ArchivePaths.prototype,
        'accept',
      )!;
      const accept = original.value as ArchivePaths['accept'];
      ArchivePaths.prototype.accept = function (entry: Entry) {
        parsed.push(
          new WeakRef(entry),
          new WeakRef(entry.extraFields),
          new WeakRef(entry.fileNameRaw),
        );
        return accept.call(this, entry);
      };
      let alive: number | null = null;
      const read = Object.getOwnPropertyDescriptor(
        ZipFile.prototype,
        'readLocalFileHeaderPromise',
      )!.value as ZipFile['readLocalFileHeaderPromise'];
      vi.spyOn(
        ZipFile.prototype,
        'readLocalFileHeaderPromise',
      ).mockImplementation(async function (this: ZipFile, entry, options) {
        if (alive === null) {
          await setImmediate();
          collect();
          alive = parsed.filter((ref) => ref.deref() !== undefined).length;
        }
        return read.call(this, entry, options);
      });
      const entries = Array.from({ length: 20 }, (_, index) => ({
        name: `${index}.txt`,
        content: 'x',
        extra: extraFields(1024),
      }));
      try {
        await store(withIndex(...entries));
      } finally {
        Object.defineProperty(ArchivePaths.prototype, 'accept', original);
      }
      expect(parsed).toHaveLength(63);
      expect(alive).toBe(0);
    });
  });

  describe('a temporary folder that cannot be removed', () => {
    const failure = Object.assign(new Error('EBUSY: /secret/name'), {
      code: 'EBUSY',
    });

    function logged() {
      return vi
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
    }

    it('keeps the result of a stored archive and logs it', async () => {
      const log = logged();
      vi.mocked(rm).mockRejectedValueOnce(failure);
      const { key } = await store(buildZip([INDEX]));
      expect(storedNames(key)).toEqual(['index.html']);
      expect(log.mock.calls).toEqual([
        ['The temporary folder of an archive could not be removed: EBUSY'],
      ]);
    });

    it('keeps the error of a failed upload and logs it', async () => {
      const log = logged();
      vi.mocked(rm).mockRejectedValueOnce(failure);
      vi.spyOn(storage, 'uploadFile').mockRejectedValue(
        new StorageUnavailableException(),
      );
      await expect(store(buildZip([INDEX]))).rejects.toThrow(
        StorageUnavailableException,
      );
      expect(log).toHaveBeenCalledWith(
        'The temporary folder of an archive could not be removed: EBUSY',
      );
    });
  });

  describe('zip bombs', () => {
    async function writtenBytes(directory: string): Promise<number> {
      const names = await readdir(directory);
      const sizes = await Promise.all(
        names.map(async (name) => (await stat(join(directory, name))).size),
      );
      return sizes.reduce((sum, size) => sum + size, 0);
    }

    it('stops at the limit, with bounded memory and time', async () => {
      const extractedBytes = 64 * 1024 * 1024;
      const zip = buildZip([INDEX, await zeroBomb('zeros.bin', 500)]);
      expect(zip.length).toBeLessThan(1024 * 1024);
      const path = await workspace.write(zip);
      const directory = join(workspace.root, 'out');
      await mkdir(directory);
      const before = process.memoryUsage.rss();
      let peak = before;
      const sample = () => {
        peak = Math.max(peak, process.memoryUsage.rss());
      };
      const sampler = setInterval(sample, 5);
      const started = performance.now();
      try {
        await expect(
          extractArchive(path, directory, { ...LIMITS, extractedBytes }),
        ).rejects.toMatchObject({ code: 'extracted_too_large' });
      } finally {
        sample();
        clearInterval(sampler);
      }
      expect(performance.now() - started).toBeLessThan(5000);
      expect(peak - before).toBeLessThan(150 * 1024 * 1024);
      const written = await writtenBytes(directory);
      expect(written).toBeGreaterThan(extractedBytes / 2);
      expect(written).toBeLessThanOrEqual(extractedBytes);
    }, 30000);

    it('refuses many tiny files before extracting any', async () => {
      const entries = Array.from({ length: 1500 }, (_, index) => ({
        name: `${index}.txt`,
        content: 'x',
      }));
      const path = await workspace.write(buildZip(entries));
      const directory = join(workspace.root, 'out');
      await mkdir(directory);
      await expect(
        extractArchive(path, directory, { ...LIMITS, files: 1000 }),
      ).rejects.toMatchObject({ code: 'too_many_files' });
      expect(await readdir(directory)).toEqual([]);
    });
  });

  describe('failures that are not the archive', () => {
    it('reports a missing archive file as it is', async () => {
      await expect(
        service.store(join(workspace.root, 'none.zip'), 'projects/1', LIMITS),
      ).rejects.toMatchObject({ code: 'ENOENT' });
      expect(await workspace.leftovers()).toEqual([]);
    });

    it('reports a disk error as it is', async () => {
      const path = await workspace.write(buildZip([INDEX]));
      await expect(
        extractArchive(path, join(workspace.root, 'none'), LIMITS),
      ).rejects.toMatchObject({ code: 'ENOENT' });
    });

    function failOnThirdUpload(): Error {
      const failure = new StorageUnavailableException();
      const upload = storage.uploadFile.bind(storage);
      let count = 0;
      vi.spyOn(storage, 'uploadFile').mockImplementation(
        async (key, filePath, contentType) => {
          await upload(key, filePath, contentType);
          count += 1;
          if (count === 3) {
            throw failure;
          }
        },
      );
      return failure;
    }

    const site = buildZip([
      INDEX,
      { name: 'a.txt' },
      { name: 'secret-name.txt' },
      { name: 'c.txt' },
    ]);

    it('keeps no file when an upload fails', async () => {
      const failure = failOnThirdUpload();
      const deletion = vi.spyOn(storage, 'deleteMany');
      await expect(store(site)).rejects.toBe(failure);
      expect(deletion).toHaveBeenCalledTimes(1);
      expect(deletion.mock.calls[0][0]).toHaveLength(3);
      expect(storage.objects.size).toBe(0);
      expect(await workspace.leftovers()).toEqual([]);
    });

    it('tries again when the deletion fails', async () => {
      const failure = failOnThirdUpload();
      const deletion = vi
        .spyOn(storage, 'deleteMany')
        .mockRejectedValueOnce(new StorageUnavailableException())
        .mockRejectedValueOnce(new StorageUnavailableException());
      const log = vi.spyOn(Logger.prototype, 'error');
      await expect(store(site)).rejects.toBe(failure);
      expect(deletion).toHaveBeenCalledTimes(3);
      expect(storage.objects.size).toBe(0);
      expect(log).not.toHaveBeenCalled();
    });

    it('logs without any name and keeps the first error', async () => {
      const failure = failOnThirdUpload();
      const deletion = vi
        .spyOn(storage, 'deleteMany')
        .mockRejectedValue(new Error('projects/1 secret-name.txt'));
      const log = vi
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
      await expect(store(site)).rejects.toBe(failure);
      expect(deletion).toHaveBeenCalledTimes(3);
      expect(log).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(log.mock.calls)).not.toMatch(
        /projects|bundle|secret|txt/,
      );
      expect(await workspace.leftovers()).toEqual([]);
    });
  });

  describe('removal of a bundle', () => {
    async function put(...keys: string[]) {
      for (const key of keys) {
        await storage.upload(key, Buffer.from('x'), 'text/plain');
      }
    }

    it('deletes the files of this bundle only', async () => {
      await put('a/bundle-1/index.html', 'a/bundle-1/js/a.js', 'a/bundle-10/b');
      await service.remove('a/bundle-1');
      expect([...storage.objects.keys()]).toEqual(['a/bundle-10/b']);
    });

    it('tries again, then logs without any name', async () => {
      const listing = vi
        .spyOn(storage, 'listKeys')
        .mockRejectedValue(new Error('secret-name'));
      const log = vi.spyOn(Logger.prototype, 'error').mockReturnValue();
      await expect(service.remove('secret/bundle')).resolves.toBeUndefined();
      expect(listing).toHaveBeenCalledTimes(3);
      expect(log).toHaveBeenCalledExactlyOnceWith(
        'The files of a discarded bundle could not be deleted',
      );
    });
  });

  describe('a folder of a repository', () => {
    const LINK = 0o120000;

    function repositoryZip(...entries: ZipEntrySpec[]): Buffer {
      return buildZip([{ name: 'repo-1a2b/' }, ...entries]);
    }

    const file = (name: string, more: Partial<ZipEntrySpec> = {}) => ({
      name: `repo-1a2b/${name}`,
      content: 'x',
      ...more,
    });

    async function publish(zip: Buffer, folder: string) {
      const path = await workspace.write(zip);
      return service.store(path, 'projects/1', LIMITS, undefined, folder);
    }

    it('keeps the files of the folder, whatever is outside it', async () => {
      const zip = repositoryZip(
        file('.env'),
        file('run.exe'),
        file('a\\b'),
        file('link', { mode: LINK }),
        { name: '../evil.js', content: 'x' },
        file('docs/'),
        file('docs/index.html'),
        file('docs/js/app.js'),
        file('docs/.nojekyll'),
        file('docs/.well/a.txt'),
        file('docs/CNAME'),
        file('docs/main.ts'),
      );
      const stored = await publish(zip, 'docs');
      expect(storedNames(stored.key)).toEqual(['index.html', 'js/app.js']);
      expect(stored.ignored).toEqual(['CNAME', 'main.ts']);
      expect(stored.bytes).toBe(2);
    });

    it('takes the root without the folder added by GitHub', async () => {
      const stored = await publish(repositoryZip(file('index.html')), '');
      expect(storedNames(stored.key)).toEqual(['index.html']);
    });

    it('refuses a symbolic link inside the folder', async () => {
      const zip = repositoryZip(
        file('docs/index.html'),
        file('docs/link', { mode: LINK }),
      );
      await expect(publish(zip, 'docs')).rejects.toMatchObject({
        code: 'symbolic_link',
        file: 'link',
      });
    });

    it('asks for an index.html in the folder', async () => {
      const zip = repositoryZip(file('index.html'), file('docs/a.js'));
      await expect(publish(zip, 'docs')).rejects.toMatchObject({
        code: 'missing_index',
      });
    });

    it('leaves a ZIP as before', async () => {
      await expectRefused(
        withIndex({ name: 'main.ts' }),
        'forbidden_file_type',
        'main.ts',
      );
      await expect(store(withIndex())).resolves.toMatchObject({ ignored: [] });
    });
  });
});
