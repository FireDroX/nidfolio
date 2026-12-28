import { crc32 } from 'node:zlib';
import type { ArchiveErrorCode } from '../../src/common/exceptions/archives/archive.exception.js';
import { buildZip, extraField, type ZipEntrySpec } from './zip-builder.js';

export interface TrappedArchive {
  name: string;
  zip: Buffer;
  code: ArchiveErrorCode;
  file: string | null;
}

export const INDEX: ZipEntrySpec = {
  name: 'index.html',
  content: '<!doctype html><title>Game</title>',
};

const HUGE = 1n << 62n;

export function withIndex(...entries: ZipEntrySpec[]): Buffer {
  return buildZip([INDEX, ...entries]);
}

export function extraFields(bytes: number): Buffer {
  return Buffer.concat(
    Array.from({ length: bytes / 4 }, () =>
      extraField(0x9999, Buffer.alloc(0)),
    ),
  );
}

function refused(
  name: string,
  zip: Buffer,
  code: ArchiveErrorCode,
  file: string | null = null,
): TrappedArchive {
  return { name, zip, code, file };
}

function entry(
  name: string,
  spec: ZipEntrySpec,
  code: ArchiveErrorCode,
  file: string | null = null,
): TrappedArchive {
  return refused(name, withIndex(spec), code, file);
}

function unicodePathName(long: string): ZipEntrySpec {
  const raw = Buffer.from([0x82]);
  const field = Buffer.alloc(5);
  field.writeUInt8(1, 0);
  field.writeUInt32LE(crc32(raw), 1);
  return {
    name: raw,
    flags: 0,
    extra: extraField(0x7075, Buffer.concat([field, Buffer.from(long)])),
  };
}

const unsafePaths = [
  '/etc/passwd.txt',
  '../outside.txt',
  'a/../../outside.txt',
  './a.txt',
  'a//b.txt',
  'C:/windows.txt',
  'c:windows.txt',
  'a\\..\\b.txt',
  '/',
].map((path) =>
  entry(
    `the path ${JSON.stringify(path)}`,
    { name: path, content: 'x' },
    'unsafe_path',
    path,
  ),
);

const controlCharacters = [
  'a\0.txt',
  'a\n.txt',
  'a\u007f.txt',
  'a\uffff.txt',
].map((path) =>
  entry(
    `the characters of ${JSON.stringify(path)}`,
    { name: path, content: 'x' },
    'unsafe_path',
    path.replace(/\p{C}/gu, '\uFFFD'),
  ),
);

const emptyName = [
  entry('an empty name', { name: '', content: 'x' }, 'unsafe_path', ''),
];

const longNames = [
  entry(
    'a very long name, cut in the error',
    { name: `${'a'.repeat(60000)}.txt`, content: 'x' },
    'path_too_long',
    'a'.repeat(200),
  ),
  entry(
    'a long name given by the unicode path field',
    unicodePathName('\u0301'.repeat(400)),
    'path_too_long',
    '\u0301'.repeat(200),
  ),
  entry(
    'more than 32 folders',
    { name: `${'a/'.repeat(33)}b.txt`, content: 'x' },
    'path_too_long',
    `${'a/'.repeat(33)}b.txt`,
  ),
];

const hiddenFiles = [
  ['.env', '.env'],
  ['a/.git/config.txt', 'a/.git/config.txt'],
  ['.well-known/', '.well-known/'],
  ['.DS_Store/a.txt', '.DS_Store/a.txt'],
].map(([path, file]) =>
  entry(
    `the hidden file ${JSON.stringify(path)}`,
    { name: path },
    'hidden_file',
    file,
  ),
);

const entryTypes = (
  [
    ['a symbolic link', { name: 'link.txt', mode: 0o120777 }],
    [
      'a link made on Windows',
      { name: 'link.txt', mode: 0o120777, versionMadeBy: 20 },
    ],
    ['a named pipe', { name: 'pipe.txt', mode: 0o010644 }],
    ['a device', { name: 'null.txt', mode: 0o020666 }],
    ['a folder without its slash', { name: 'folder.txt', mode: 0o040755 }],
  ] satisfies [string, ZipEntrySpec][]
).map(([name, spec]) =>
  entry(name, { ...spec, content: '/etc/passwd' }, 'symbolic_link', spec.name),
);

const encrypted = [
  entry(
    'an encrypted file',
    { name: 'secret.txt', content: 'x', flags: 0x801 },
    'encrypted_file',
    'secret.txt',
  ),
  entry(
    'strong encryption',
    { name: 'secret.txt', content: 'x', flags: 0x841 },
    'invalid_archive',
  ),
];

const duplicates = (
  [
    ['the same name', ['a.txt', 'a.txt'], 'a.txt'],
    ['another case', ['a.txt', 'A.TXT'], 'A.TXT'],
    ['another folder case', ['Img/a.png', 'img/b.png'], 'img'],
    ['another unicode form', ['é.txt', 'e\u0301.txt'], 'é.txt'],
    ['a folder declared twice', ['img/', 'img/'], 'img'],
  ] satisfies [string, string[], string][]
).map(([name, paths, file]) =>
  refused(
    name,
    withIndex(...paths.map((path) => ({ name: path }))),
    'duplicate_path',
    file,
  ),
);

const conflicts = (
  [
    [['a.js', 'a.js/b.js'], 'a.js'],
    [['a.js/b.js', 'a.js'], 'a.js'],
    [['a.js', 'a.js/'], 'a.js'],
    [['a.js/', 'a.js'], 'a.js'],
    [['A.js', 'a.js/b.js'], 'a.js'],
    [['x/a.js', 'x/a.js/deep/b.js'], 'x/a.js'],
  ] satisfies [string[], string][]
).map(([paths, file]) =>
  refused(
    `a file and a folder in ${JSON.stringify(paths)}`,
    withIndex(...paths.map((path) => ({ name: path }))),
    'path_conflict',
    file,
  ),
);

const forbiddenTypes = [
  ...[
    'setup.exe',
    'install.msi',
    'run.sh',
    'index.php',
    'app.py',
    'inner.zip',
    'library.so',
    'page.html.exe',
    'LICENSE',
    'file.',
    'a.html/b',
  ].map((path) =>
    entry(
      `the file type of ${path}`,
      { name: path, content: 'x' },
      'forbidden_file_type',
      path,
    ),
  ),
  entry(
    'a file type hidden by a direction override',
    { name: 'a\u202Egpj.exe' },
    'forbidden_file_type',
    'a\uFFFDgpj.exe',
  ),
];

const missingIndex = (
  [
    ['no file', []],
    ['only another spelling of index.html', [{ name: 'Index.html' }]],
    [
      'index.html in one of two folders',
      [{ name: 'a/index.html' }, { name: 'b/c.js' }],
    ],
  ] satisfies [string, ZipEntrySpec[]][]
).map(([name, entries]) => refused(name, buildZip(entries), 'missing_index'));

const singleFolder = [
  refused(
    'everything in one folder',
    buildZip([
      { name: 'site/' },
      { name: 'site/index.html' },
      { name: 'site/a.js' },
      { name: '__MACOSX/site/._a.js' },
    ]),
    'missing_index',
    'site',
  ),
];

const valid = buildZip([INDEX, { name: 'a.txt', content: 'hello' }]);

const damaged = (
  [
    ['an empty file', Buffer.alloc(0)],
    ['a text file', Buffer.from('this is not a ZIP archive, just text')],
    ['a truncated archive', valid.subarray(0, valid.length - 30)],
    ['an archive without its start', valid.subarray(40)],
    ['a wrong checksum', withIndex({ name: 'a.txt', content: 'x', crc: 1 })],
    [
      'an unknown compression',
      withIndex({ name: 'a.txt', content: 'x', method: 12 }),
    ],
    [
      'broken compressed data',
      withIndex({
        name: 'a.txt',
        method: 8,
        data: Buffer.from([0xff, 0xff, 0xff]),
      }),
    ],
    [
      'data past the end',
      withIndex({ name: 'a.txt', content: 'x', compressedSize: 100000 }),
    ],
    [
      'a huge offset of the end record',
      buildZip([INDEX], { zip64EndRecordOffset: HUGE }),
    ],
    [
      'a huge offset of the directory',
      buildZip([INDEX], { zip64DirectoryOffset: HUGE }),
    ],
    [
      'a huge offset of a file',
      withIndex({ name: 'a.txt', content: 'x', zip64Offset: HUGE }),
    ],
    [
      'an offset past the end',
      withIndex({ name: 'a.txt', content: 'x', offset: 100000 }),
    ],
  ] satisfies [string, Buffer][]
).map(([name, zip]) => refused(name, zip, 'invalid_archive'));

const hugeOffset = [
  refused(
    'the 98-byte archive with a huge offset',
    buildZip([], { zip64DirectoryOffset: HUGE, zip64EntryCount: 1n }),
    'invalid_archive',
  ),
];

const sharedData = [
  refused(
    'entries that share the same data',
    buildZip([
      { name: 'index.html', content: 'x'.repeat(1000), method: 0 },
      ...Array.from({ length: 20 }, (_, index) => ({
        name: `copy-${index}.txt`,
        content: 'x'.repeat(1000),
        data: Buffer.alloc(0),
        method: 0,
        offset: 0,
        compressedSize: 1000,
      })),
    ]),
    'invalid_archive',
  ),
];

const oversizedMetadata = (
  [
    ['extra field', { extra: extraFields(65532) }],
    ['extra field one field too long', { extra: extraFields(1028) }],
    ['comment', { comment: Buffer.alloc(1025, 'c') }],
  ] satisfies [string, Partial<ZipEntrySpec>][]
).map(([name, metadata]) =>
  entry(
    `an oversized ${name}`,
    { name: 'a.txt', ...metadata },
    'invalid_archive',
  ),
);

const lyingSizes = [
  entry(
    'a size announced smaller than the data',
    { name: 'a.txt', content: 'x'.repeat(5000), uncompressedSize: 1 },
    'invalid_archive',
  ),
  entry(
    'a size announced far larger than the data',
    { name: 'a.txt', content: 'x', uncompressedSize: 0xfffffffe },
    'invalid_archive',
  ),
];

const announcedEntries = [
  refused(
    'a huge announced number of entries',
    buildZip([INDEX], { zip64EntryCount: HUGE }),
    'too_many_files',
  ),
];

export const TRAPPED = {
  unsafePaths,
  controlCharacters,
  emptyName,
  longNames,
  hiddenFiles,
  entryTypes,
  encrypted,
  duplicates,
  conflicts,
  forbiddenTypes,
  missingIndex,
  singleFolder,
  damaged,
  hugeOffset,
  sharedData,
  oversizedMetadata,
  lyingSizes,
  announcedEntries,
};
