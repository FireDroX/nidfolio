import { InvalidCvPhoneException } from '../../common/exceptions/cv-settings/invalid-cv-phone.exception.js';
import { InvalidCvProjectException } from '../../common/exceptions/cv-settings/invalid-cv-project.exception.js';
import { PortfolioNotFoundException } from '../../common/exceptions/portfolios/portfolio-not-found.exception.js';
import type { CvGeneratorService } from '../../cv-documents/services/cv-generator.service.js';
import type { CvSettings } from '../../portfolios/entities/cv-settings.js';
import type { PortfoliosService } from '../../portfolios/services/portfolios.service.js';
import type { Project } from '../../projects/entities/project.entity.js';
import type { ProjectsService } from '../../projects/services/projects.service.js';
import type { ReplaceCvSettingsDto } from '../dto/replace-cv-settings.dto.js';
import { CvSettingsService } from './cv-settings.service.js';

const PORTFOLIO = { id: 3, displayName: 'Chloé Martin', username: 'chloe' };
const CONTENT = { links: [], pathSteps: [], skills: [] };
const OMISSIONS = { projects: 1, characters: [] };
const PDF = Buffer.from('%PDF');
const EMPTY: ReplaceCvSettingsDto = {
  title: { fr: null },
  phone: null,
  projects: null,
};

function project(publicId: string, featured = false): Project {
  return { publicId, featured, published: true } as Project;
}

describe('CvSettingsService', () => {
  const find = vi.fn();
  const save = vi.fn();
  const getOwn = vi.fn();
  const getContent = vi.fn();
  const findPublished = vi.fn();
  const generate = vi.fn();
  const service = new CvSettingsService(
    { find, save },
    { getOwn, getContent } as unknown as PortfoliosService,
    { findPublished } as unknown as ProjectsService,
    { generate } as unknown as CvGeneratorService,
  );

  beforeEach(() => {
    vi.resetAllMocks();
    getOwn.mockResolvedValue(PORTFOLIO);
    getContent.mockResolvedValue(CONTENT);
    findPublished.mockResolvedValue(
      ['a', 'b', 'c', 'd', 'e', 'f'].map((id) =>
        project(id, id === 'c' || id === 'e'),
      ),
    );
    find.mockResolvedValue(null);
    generate.mockResolvedValue({ pdf: PDF, pages: 1, omissions: OMISSIONS });
  });

  function stored(changes: Partial<CvSettings>): void {
    find.mockResolvedValue({
      title: null,
      phone: null,
      projects: null,
      ...changes,
    });
  }

  async function chosen(): Promise<string[]> {
    await service.generate(7, 'fr');
    const [[request]] = generate.mock.calls as [[{ projects: Project[] }]];
    return request.projects.map(({ publicId }) => publicId);
  }

  it.each([
    ['reading', () => service.get(7)],
    ['replacing', () => service.replace(7, EMPTY)],
    ['generating', () => service.generate(7, 'fr')],
  ])('needs a portfolio for %s', async (_case, call) => {
    getOwn.mockRejectedValue(new PortfolioNotFoundException());
    await expect(call()).rejects.toThrow(PortfolioNotFoundException);
    expect(save).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
  });

  it('gives no title, phone nor choice before any setting', async () => {
    await expect(service.get(7)).resolves.toEqual({
      title: null,
      phone: null,
      projects: null,
    });
  });

  it('takes four published projects by default, featured ones first', async () => {
    const result = await service.generate(7, 'en');
    expect(result).toEqual({
      pdf: PDF,
      omissions: OMISSIONS,
      fileName: 'cv-chloe-martin.pdf',
    });
    expect(getOwn).toHaveBeenCalledExactlyOnceWith(7);
    expect(findPublished).toHaveBeenCalledExactlyOnceWith(PORTFOLIO.id);
    expect(generate.mock.calls).toEqual([
      [
        {
          portfolio: PORTFOLIO,
          content: CONTENT,
          projects: ['c', 'e', 'a', 'b'].map((id) =>
            project(id, id === 'c' || id === 'e'),
          ),
          locale: 'en',
          title: null,
          phone: null,
        },
      ],
    ]);
  });

  it('takes the chosen projects in their order, with the title and the phone', async () => {
    const title = { fr: 'Développeuse' };
    stored({ title, phone: '06 12 34 56 78', projects: ['f', 'a', 'c'] });
    await expect(chosen()).resolves.toEqual(['f', 'a', 'c']);
    expect(generate.mock.calls[0][0]).toMatchObject({
      title,
      phone: '06 12 34 56 78',
    });
  });

  it.each([
    [['gone', 'b'], ['b']],
    [['gone', 'hidden'], []],
    [[], []],
  ])(
    'skips what is no longer published among %j, without another choice',
    async (projects, kept) => {
      stored({ projects });
      await expect(chosen()).resolves.toEqual(kept);
      await expect(service.get(7)).resolves.toMatchObject({ projects: kept });
      expect(save).not.toHaveBeenCalled();
    },
  );

  it('saves cleaned settings', async () => {
    const saved = {
      title: { en: 'Developer' },
      phone: '+33 6 12 34 56 78',
      projects: ['b', 'a'],
    };
    await expect(
      service.replace(7, {
        title: { fr: '  ', en: ' Developer ' },
        phone: ' +33\u00a06 12 34 56 78 ',
        projects: ['b', 'a'],
      }),
    ).resolves.toEqual(saved);
    expect(save.mock.calls).toEqual([[PORTFOLIO.id, saved]]);
  });

  it.each([null, []])(
    'saves %j as the choice of projects',
    async (projects) => {
      await service.replace(7, { ...EMPTY, phone: ' ', projects });
      expect(save.mock.calls).toEqual([
        [PORTFOLIO.id, { title: null, phone: null, projects }],
      ]);
    },
  );

  it.each(['hidden', 'deleted', 'foreign'])(
    'refuses a %s project like any unpublished one, saving nothing',
    async (publicId) => {
      const refusal = await service
        .replace(7, { ...EMPTY, projects: ['a', publicId] })
        .catch((error: unknown) => error);
      expect(refusal).toBeInstanceOf(InvalidCvProjectException);
      expect((refusal as InvalidCvProjectException).getResponse()).toEqual({
        message: 'Invalid field',
        field: 'projects',
      });
      expect(save).not.toHaveBeenCalled();
    },
  );

  it('saves nothing with an invalid phone', async () => {
    await expect(
      service.replace(7, { ...EMPTY, phone: 'nope' }),
    ).rejects.toThrow(InvalidCvPhoneException);
    expect(save).not.toHaveBeenCalled();
  });
});
