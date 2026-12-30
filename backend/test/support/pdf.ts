export interface PdfLine {
  x: number;
  y: number;
  text: string;
  size?: number;
  white?: boolean;
}

export interface PdfPage {
  lines?: PdfLine[];
  links?: string[];
  image?: boolean;
  deflated?: Buffer;
}

const PAGE = { width: 595, height: 842 };
const WIN_ANSI: Record<string, number> = { '’': 0x92, '–': 0x96, '•': 0x95 };

export function column(
  x: number,
  lines: string[],
  { top = 780, leading = 18 } = {},
): PdfLine[] {
  return lines.map((text, index) => ({ x, y: top - index * leading, text }));
}

function hex(text: string, extra: string[] = []): string {
  return Buffer.from(
    [...text].map((character) => {
      const code = WIN_ANSI[character] ?? character.codePointAt(0)!;
      if (code <= 0xff && code !== 0xad) {
        return code;
      }
      if (!extra.includes(character)) {
        extra.push(character);
      }
      return extra.indexOf(character) + 1;
    }),
  ).toString('hex');
}

function toUnicode(extra: string[]): Buffer {
  const entries = extra.map((character, index) => {
    const target = Buffer.from(character, 'utf16le').swap16().toString('hex');
    return `<${(index + 1).toString(16).padStart(2, '0')}> <${target}>`;
  });
  return Buffer.from(
    `1 begincodespacerange <00> <ff> endcodespacerange\n${entries.length} beginbfchar\n${entries.join('\n')}\nendbfchar`,
  );
}

function stream(body: Buffer, entries = ''): Buffer {
  return Buffer.concat([
    Buffer.from(`<< /Length ${body.length} ${entries}>>\nstream\n`),
    body,
    Buffer.from('\nendstream'),
  ]);
}

function content({ lines = [], image }: PdfPage, extra: string[]): Buffer {
  const texts = lines.map(
    ({ x, y, text, size = 11, white }) =>
      `${white ? '1' : '0'} g BT /F1 ${size} Tf 1 0 0 1 ${x} ${y} Tm <${hex(text, extra)}> Tj ET`,
  );
  if (image) {
    texts.push(`q ${PAGE.width} 0 0 ${PAGE.height} 0 0 cm /Im1 Do Q`);
  }
  return Buffer.from(texts.join('\n'));
}

export function pdf(pages: PdfPage[], { encrypted = false } = {}): Buffer {
  const objects: (Buffer | string)[] = [];
  const extra: string[] = [];
  const add = (object: Buffer | string) => objects.push(object);
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add('');
  add('');
  add(
    stream(
      Buffer.from([0x80]),
      '/Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8 ',
    ),
  );
  const kids = pages.map((page) => {
    const contents = add(
      page.deflated
        ? stream(page.deflated, '/Filter /FlateDecode ')
        : stream(content(page, extra)),
    );
    const annotations = (page.links ?? []).map(
      (url) =>
        `${add(`<< /Type /Annot /Subtype /Link /Rect [0 0 10 10] /A << /S /URI /URI <${hex(url)}> >> >>`)} 0 R`,
    );
    return add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Contents ${contents} 0 R /Annots [${annotations.join(' ')}] /Resources << /Font << /F1 3 0 R >> /XObject << /Im1 4 0 R >> >> >>`,
    );
  });
  const map = extra.length
    ? `/ToUnicode ${add(stream(toUnicode(extra)))} 0 R`
    : '';
  objects[2] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding ${map} >>`;
  objects[1] = `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((kid) => `${kid} 0 R`).join(' ')}] >>`;
  const lock = encrypted
    ? add(
        `<< /Filter /Standard /V 1 /R 2 /P -4 /O <${'ab'.repeat(32)}> /U <${'cd'.repeat(32)}> >>`,
      )
    : null;

  const parts = [Buffer.from('%PDF-1.7\n')];
  let length = parts[0].length;
  const offsets = objects.map((object, index) => {
    const offset = length;
    const part = Buffer.concat([
      Buffer.from(`${index + 1} 0 obj\n`),
      Buffer.from(object),
      Buffer.from('\nendobj\n'),
    ]);
    parts.push(part);
    length += part.length;
    return offset;
  });
  const table = offsets
    .map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`)
    .join('');
  const id = '01'.repeat(16);
  const trailer = `/Size ${objects.length + 1} /Root 1 0 R${lock ? ` /Encrypt ${lock} 0 R /ID [<${id}> <${id}>]` : ''}`;
  parts.push(
    Buffer.from(
      `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${table}trailer\n<< ${trailer} >>\nstartxref\n${length}\n%%EOF\n`,
    ),
  );
  return Buffer.concat(parts);
}
