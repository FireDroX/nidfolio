import { once } from 'node:events';
import { crc32, createDeflateRaw, deflateRawSync } from 'node:zlib';

export interface ZipEntrySpec {
  name: string | Buffer;
  content?: string | Buffer;
  data?: Buffer;
  method?: number;
  flags?: number;
  mode?: number;
  versionMadeBy?: number;
  crc?: number;
  compressedSize?: number;
  uncompressedSize?: number;
  offset?: number;
  zip64Offset?: bigint;
  extra?: Buffer;
  comment?: Buffer;
}

export interface ZipEndSpec {
  zip64EndRecordOffset?: bigint;
  zip64DirectoryOffset?: bigint;
  zip64EntryCount?: bigint;
}

export const UTF8_FLAG = 0x800;

function record(size: number, fill: (buffer: Buffer) => void): Buffer {
  const buffer = Buffer.alloc(size);
  fill(buffer);
  return buffer;
}

export function extraField(id: number, data: Buffer): Buffer {
  const header = record(4, (buffer) => {
    buffer.writeUInt16LE(id, 0);
    buffer.writeUInt16LE(data.length, 2);
  });
  return Buffer.concat([header, data]);
}

function encode(spec: ZipEntrySpec, offset: number) {
  const name = Buffer.from(spec.name);
  const content = Buffer.from(spec.content ?? '');
  const method = spec.method ?? (content.length > 0 ? 8 : 0);
  const data = spec.data ?? (method === 8 ? deflateRawSync(content) : content);
  const checksum = spec.crc ?? crc32(content);
  const compressedSize = spec.compressedSize ?? data.length;
  const uncompressedSize = spec.uncompressedSize ?? content.length;
  const flags = spec.flags ?? UTF8_FLAG;
  const mode = spec.mode ?? (name.at(-1) === 0x2f ? 0o040755 : 0o100644);
  const zip64 =
    spec.zip64Offset === undefined
      ? Buffer.alloc(0)
      : extraField(
          1,
          record(8, (buffer) => buffer.writeBigUInt64LE(spec.zip64Offset!)),
        );
  const extra = Buffer.concat([zip64, spec.extra ?? Buffer.alloc(0)]);
  const comment = spec.comment ?? Buffer.alloc(0);

  const local = record(30, (buffer) => {
    buffer.writeUInt32LE(0x04034b50, 0);
    buffer.writeUInt16LE(20, 4);
    buffer.writeUInt16LE(flags, 6);
    buffer.writeUInt16LE(method, 8);
    buffer.writeUInt32LE(checksum, 14);
    buffer.writeUInt32LE(compressedSize, 18);
    buffer.writeUInt32LE(uncompressedSize, 22);
    buffer.writeUInt16LE(name.length, 26);
  });
  const central = record(46, (buffer) => {
    buffer.writeUInt32LE(0x02014b50, 0);
    buffer.writeUInt16LE(spec.versionMadeBy ?? 0x031e, 4);
    buffer.writeUInt16LE(20, 6);
    buffer.writeUInt16LE(flags, 8);
    buffer.writeUInt16LE(method, 10);
    buffer.writeUInt32LE(checksum, 16);
    buffer.writeUInt32LE(compressedSize, 20);
    buffer.writeUInt32LE(uncompressedSize, 24);
    buffer.writeUInt16LE(name.length, 28);
    buffer.writeUInt16LE(extra.length, 30);
    buffer.writeUInt16LE(comment.length, 32);
    buffer.writeUInt32LE((mode << 16) >>> 0, 38);
    buffer.writeUInt32LE(
      spec.zip64Offset === undefined ? (spec.offset ?? offset) : 0xffffffff,
      42,
    );
  });
  return {
    local: Buffer.concat([local, name, data]),
    central: Buffer.concat([central, name, extra, comment]),
  };
}

function zip64End(
  spec: ZipEndSpec,
  entryCount: number,
  directoryOffset: number,
  directorySize: number,
): Buffer {
  const { zip64EndRecordOffset, zip64DirectoryOffset, zip64EntryCount } = spec;
  if (
    zip64EndRecordOffset === undefined &&
    zip64DirectoryOffset === undefined &&
    zip64EntryCount === undefined
  ) {
    return Buffer.alloc(0);
  }
  const count = zip64EntryCount ?? BigInt(entryCount);
  const end = record(56, (buffer) => {
    buffer.writeUInt32LE(0x06064b50, 0);
    buffer.writeBigUInt64LE(44n, 4);
    buffer.writeBigUInt64LE(count, 24);
    buffer.writeBigUInt64LE(count, 32);
    buffer.writeBigUInt64LE(BigInt(directorySize), 40);
    buffer.writeBigUInt64LE(
      zip64DirectoryOffset ?? BigInt(directoryOffset),
      48,
    );
  });
  const locator = record(20, (buffer) => {
    buffer.writeUInt32LE(0x07064b50, 0);
    buffer.writeBigUInt64LE(
      zip64EndRecordOffset ?? BigInt(directoryOffset + directorySize),
      8,
    );
    buffer.writeUInt32LE(1, 16);
  });
  return Buffer.concat([end, locator]);
}

export function buildZip(specs: ZipEntrySpec[], end: ZipEndSpec = {}): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const spec of specs) {
    const { local, central } = encode(spec, offset);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const directory = Buffer.concat(centrals);
  const count = Math.min(specs.length, 0xffff);
  const eocd = record(22, (buffer) => {
    buffer.writeUInt32LE(0x06054b50, 0);
    buffer.writeUInt16LE(count, 8);
    buffer.writeUInt16LE(count, 10);
    buffer.writeUInt32LE(directory.length, 12);
    buffer.writeUInt32LE(offset, 16);
  });
  return Buffer.concat([
    ...locals,
    directory,
    zip64End(end, specs.length, offset, directory.length),
    eocd,
  ]);
}

export async function zeroBomb(
  name: string,
  megabytes: number,
): Promise<ZipEntrySpec> {
  const deflate = createDeflateRaw();
  const compressed: Buffer[] = [];
  deflate.on('data', (chunk: Buffer) => compressed.push(chunk));
  const block = Buffer.alloc(1024 * 1024);
  let checksum = 0;
  for (let index = 0; index < megabytes; index += 1) {
    checksum = crc32(block, checksum);
    if (!deflate.write(block)) {
      await once(deflate, 'drain');
    }
  }
  deflate.end();
  await once(deflate, 'end');
  return {
    name,
    method: 8,
    data: Buffer.concat(compressed),
    crc: checksum,
    uncompressedSize: megabytes * block.length,
  };
}
