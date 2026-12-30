import { Logger } from '@nestjs/common';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import {
  fakeUpload,
  multipart,
  type Part,
  partHeader,
} from '../../../test/support/multipart.js';
import { column, pdf, type PdfPage } from '../../../test/support/pdf.js';
import { CvTooLargeException } from '../../common/exceptions/cv-imports/cv-too-large.exception.js';
import { CvTooManyPagesException } from '../../common/exceptions/cv-imports/cv-too-many-pages.exception.js';
import { CvTooMuchTextException } from '../../common/exceptions/cv-imports/cv-too-much-text.exception.js';
import { UnreadableCvException } from '../../common/exceptions/cv-imports/unreadable-cv.exception.js';
import { InvalidRequestException } from '../../common/exceptions/validation/invalid-request.exception.js';
import { FORM_OVERHEAD_BYTES } from '../../common/uploads/file-receiver.js';
import { MAX_CV_BYTES } from '../cv-imports.constants.js';
import { CvExtractionService } from './cv-extraction.service.js';
import { PdfTextReaderService } from './pdf-text-reader.service.js';

const FRENCH = [
  'Camille Exemple',
  'Développeuse à la recherche d’un stage',
  'Expériences professionnelles',
  'Réalisation d’une application de réservation',
  'Formation en génie logiciel',
  'Compétences : Node.js, Socket.io, ASP.NET/C#',
  'Bénévolat dans une association étudiante',
];
const ENGLISH = [
  'About me',
  'Curious and careful student',
  'Projects',
  'A multiplayer puzzle game played in the browser',
  'Languages: French and English',
  'Interests: hiking, cooking and chess',
  'References available on request',
];
const FILLER = 'Une ligne de texte ordinaire pour ce CV fictif';

const filled: PdfPage = { lines: column(40, [FILLER, FILLER]) };

describe('CvExtractionService', () => {
  const previous = process.env.TMPDIR;
  const service = new CvExtractionService(new PdfTextReaderService());
  let sandbox: string;

  const file = (document: Buffer): Part => ({
    name: 'file',
    filename: 'cv.pdf',
    content: document,
  });
  const consent = (content: string): Part => ({ name: 'consent', content });
  const send = (...parts: Part[]) =>
    service.extract(fakeUpload(multipart(...parts)));
  const extract = (document: Buffer) => send(file(document), consent('true'));

  beforeEach(async () => {
    sandbox = await mkdtemp(join(tmpdir(), 'cv-spec-'));
    process.env.TMPDIR = sandbox;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    expect(await readdir(sandbox)).toEqual([]);
    if (previous === undefined) {
      delete process.env.TMPDIR;
    } else {
      process.env.TMPDIR = previous;
    }
    await rm(sandbox, { recursive: true, force: true });
  });

  describe('reads every line', () => {
    const left = column(40, FRENCH);
    const right = column(330, ENGLISH);

    it.each([
      ['written line by line', left.flatMap((line, i) => [line, right[i]])],
      ['written column by column', [...left, ...right]],
      ['written right column first', [...right, ...left]],
      [
        'with the right column first on each line',
        left.flatMap((line, i) => [right[i], line]),
      ],
      [
        'with columns that nearly touch',
        left.flatMap((line, i) => [line, { ...right[i], x: 275 }]),
      ],
    ])('of two columns, %s', async (_, lines) => {
      const { text } = await extract(pdf([{ lines }]));
      for (const line of [...FRENCH, ...ENGLISH]) {
        expect(text).toContain(line);
      }
    });

    it('of several pages, separated by a blank line', async () => {
      const { text } = await extract(
        pdf([
          { lines: column(40, FRENCH.slice(0, 2)) },
          { lines: column(40, ENGLISH.slice(0, 2)) },
        ]),
      );
      expect(text).toBe(
        `${FRENCH.slice(0, 2).join('\n')}\n\n${ENGLISH.slice(0, 2).join('\n')}`,
      );
    });
  });

  it('keeps white text, but drops tiny and off-page text', async () => {
    const { text } = await extract(
      pdf([
        {
          lines: [
            ...column(40, FRENCH.slice(0, 3)),
            { x: 40, y: 600, text: 'Texte blanc sur fond coloré', white: true },
            { x: 40, y: 500, text: 'Instruction minuscule', size: 1 },
            { x: 40, y: 2000, text: 'Instruction hors de la page' },
            { x: -900, y: 400, text: 'Instruction à gauche' },
            { x: 40, y: 300, text: 'Petit mais lisible', size: 3 },
          ],
        },
      ]),
    );
    expect(text).toContain('Texte blanc sur fond coloré');
    expect(text).toContain('Petit mais lisible');
    expect(text).not.toContain('Instruction');
  });

  it('lists the links apart and takes the e-mail and the phone out', async () => {
    const contents = await extract(
      pdf([
        {
          lines: column(40, [
            ...FRENCH,
            'camille@exemple.fr – 06 12 34 56 78',
            'github.com/camille – camille.dev',
          ]),
          links: [
            'https://camille.dev/',
            'mailto:autre@exemple.fr',
            'javascript:alert(1)',
            'file:///etc/passwd',
          ],
        },
      ]),
    );
    expect(contents).toMatchObject({
      email: 'camille@exemple.fr',
      phone: '06 12 34 56 78',
      links: ['https://github.com/camille', 'https://camille.dev/'],
    });
    for (const gone of ['@', '06 12', 'github.com', 'camille.dev']) {
      expect(contents.text).not.toContain(gone);
    }
  });

  it('reads an e-mail, a phone and a link wrapped on two lines', async () => {
    const contents = await extract(
      pdf([
        {
          lines: column(40, [
            ...FRENCH,
            'marie.exemplaire.fictive',
            '@example.com',
            'Phone: +33 6 39 98',
            '12 34',
            'github.com/marie-fictive-',
            'demo',
            'https://example.com/marie/pro',
            'jets',
          ]),
          links: ['https://example.com/marie/projets'],
        },
      ]),
    );
    expect(contents).toMatchObject({
      email: 'marie.exemplaire.fictive@example.com',
      phone: '+33 6 39 98 12 34',
      links: [
        'https://github.com/marie-fictive-demo',
        'https://example.com/marie/projets',
      ],
    });
    expect(contents.text).toBe(`${FRENCH.join('\n')}\n\nPhone:`);
  });

  it('removes invisible characters, even inside an address', async () => {
    const line =
      'Dé\u00adve\u200blop\u202epement\u00a0web camille\u200b@exemple.fr';
    const { text, email } = await extract(
      pdf([{ lines: column(40, [...FRENCH, line]) }]),
    );
    expect(email).toBe('camille@exemple.fr');
    expect(text).toContain('Développement web');
    expect(text).not.toMatch(/[^\n\P{C}]|[\u00a0\u00ad]/u);
  });

  it('accepts the consent sent before the file', async () => {
    const document = pdf([{ lines: column(40, FRENCH) }]);
    await expect(send(consent('true'), file(document))).resolves.toHaveProperty(
      'text',
    );
  });

  describe('without an explicit consent', () => {
    const document = pdf([{ lines: column(40, FRENCH) }]);

    async function expectRefusal(
      sending: Promise<unknown>,
      message: string,
    ): Promise<void> {
      const refusal = await sending.then(
        () => expect.fail('the CV was read'),
        (error: unknown) => error as InvalidRequestException,
      );
      expect(refusal).toBeInstanceOf(InvalidRequestException);
      expect(refusal.getResponse()).toEqual({ message, field: 'consent' });
    }

    it('asks for it, without reading the PDF', async () => {
      const read = vi.spyOn(PdfTextReaderService.prototype, 'read');
      await expectRefusal(send(file(document)), 'Missing field');
      expect(read).not.toHaveBeenCalled();
    });

    it.each(['false', 'TRUE', 'true ', '1', 'on', ''])(
      'refuses %j, without reading the PDF',
      async (value) => {
        const read = vi.spyOn(PdfTextReaderService.prototype, 'read');
        await expectRefusal(
          send(file(document), consent(value)),
          'Invalid field',
        );
        expect(read).not.toHaveBeenCalled();
      },
    );
  });

  describe('refuses', () => {
    it('a file over 5 MB, on its announced size', async () => {
      const body = new Readable({
        read: () => expect.fail('the body was read'),
      });
      const length = String(MAX_CV_BYTES + FORM_OVERHEAD_BYTES + 1);
      await expect(
        service.extract(fakeUpload(body, { 'content-length': length })),
      ).rejects.toThrow(CvTooLargeException);
    });

    it('a file over 5 MB sent without a length', async () => {
      const read = vi.spyOn(PdfTextReaderService.prototype, 'read');
      const chunk = Buffer.alloc(64 * 1024, ' ');
      let sent = 0;
      const body = new Readable({
        read() {
          if (sent === 0) {
            this.push(partHeader({ name: 'file', filename: 'cv.pdf' }));
          }
          sent += chunk.length;
          setImmediate(() => this.push(chunk));
        },
      });
      await expect(service.extract(fakeUpload(body))).rejects.toThrow(
        CvTooLargeException,
      );
      expect(read).not.toHaveBeenCalled();
      body.destroy();
    });

    it('more than 10 pages, and accepts 10', async () => {
      const pages = (count: number) =>
        pdf(Array.from({ length: count }, () => filled));
      await expect(extract(pages(11))).rejects.toThrow(CvTooManyPagesException);
      await expect(extract(pages(10))).resolves.toHaveProperty('text');
    });

    const crowded = (size: number) =>
      pdf(
        Array.from({ length: 3 }, () => ({
          lines: Array.from({ length: 70 }, (_, index) => ({
            x: 1,
            y: 100 + index * 10,
            text: 'a'.repeat(200),
            size,
          })),
        })),
      );

    it.each([
      ['too much text', 4],
      ['too much hidden text', 1],
    ])('%s', async (_, size) => {
      await expect(extract(crowded(size))).rejects.toThrow(
        CvTooMuchTextException,
      );
    });

    const whole = pdf([{ lines: column(40, FRENCH) }]);

    it.each([
      ['a scanned PDF', pdf([{ image: true }])],
      ['a nearly empty PDF', pdf([{ lines: column(40, ['Camille']) }])],
      ['a truncated PDF', whole.subarray(0, 120)],
      [
        'random bytes after the signature',
        Buffer.concat([
          Buffer.from('%PDF-1.7\n'),
          Buffer.from(
            Array.from({ length: 4000 }, (_, i) => (i * 7919 + i * i) % 256),
          ),
        ]),
      ],
      ['an encrypted PDF', pdf([filled], { encrypted: true })],
      ['another kind of file', Buffer.from('PK\u0003\u0004 not a PDF')],
      ['an empty file', Buffer.alloc(0)],
    ])('%s', async (_, document) => {
      await expect(extract(document)).rejects.toThrow(UnreadableCvException);
    });
  });

  it('logs nothing from a CV', async () => {
    const written: string[] = [];
    const record = (...values: unknown[]) => {
      written.push(values.map(String).join(' '));
      return true;
    };
    for (const level of ['log', 'warn', 'error', 'debug', 'verbose'] as const) {
      vi.spyOn(Logger.prototype, level).mockImplementation(record);
    }
    vi.spyOn(process.stdout, 'write').mockImplementation(record);
    vi.spyOn(process.stderr, 'write').mockImplementation(record);
    const secret = pdf([
      { lines: column(40, ['SecretName secret@exemple.fr', ...FRENCH]) },
    ]);

    await extract(secret);
    await expect(extract(secret.subarray(0, 300))).rejects.toThrow();
    vi.restoreAllMocks();

    expect(written.join('\n')).not.toMatch(/SecretName|secret@|Camille/);
  });
});
