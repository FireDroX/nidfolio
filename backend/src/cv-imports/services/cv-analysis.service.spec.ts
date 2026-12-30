import { Logger } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { CVS } from '../../../test/fixtures/cvs.js';
import {
  OBEYED_ANSWER,
  OVERREACH,
  PAYLOADS,
  TRAPPED_CV,
  TRAPPED_LINKS,
  trappedCv,
} from '../../../test/fixtures/trapped-cvs.js';
import {
  FAKE_WORKERS_AI,
  FAKE_WORKERS_AI_NEURONS,
  FakeWorkersAi,
} from '../../../test/support/fake-workers-ai.js';
import { CvAnalysisUnavailableException } from '../../common/exceptions/cv-imports/cv-analysis-unavailable.exception.js';
import { CvImportsDisabledException } from '../../common/exceptions/cv-imports/cv-imports-disabled.exception.js';
import { SchemaValidationPipe } from '../../common/pipes/schema-validation.pipe.js';
import { CREATE_SKILL_SCHEMA } from '../../portfolios/dto/create-skill.dto.js';
import { REPLACE_LINKS_SCHEMA } from '../../portfolios/dto/replace-links.dto.js';
import { UPDATE_PATH_STEP_SCHEMA } from '../../portfolios/dto/update-path-step.dto.js';
import { UPDATE_PROFILE_SCHEMA } from '../../portfolios/dto/update-profile.dto.js';
import { UPDATE_PROJECT_SCHEMA } from '../../projects/dto/update-project.dto.js';
import { CvImportsModule } from '../cv-imports.module.js';
import type { CvProposal } from '../cv-proposal.interface.js';
import { CvAnalysisService } from './cv-analysis.service.js';
import { WorkersAiService } from './workers-ai.service.js';

const PIPES = {
  profile: new SchemaValidationPipe(UPDATE_PROFILE_SCHEMA),
  links: new SchemaValidationPipe(REPLACE_LINKS_SCHEMA),
  step: new SchemaValidationPipe(UPDATE_PATH_STEP_SCHEMA),
  skill: new SchemaValidationPipe(CREATE_SKILL_SCHEMA),
  project: new SchemaValidationPipe(UPDATE_PROJECT_SCHEMA),
};

const withoutNull = (value: object) =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null));

function expectAcceptedByTheApi(proposal: CvProposal): void {
  const { location, ...texts } = proposal.profile;
  PIPES.profile.transform({ ...withoutNull(texts), location });
  PIPES.links.transform({ links: proposal.links });
  for (const { place, ...step } of proposal.path) {
    PIPES.step.transform(place === null ? step : { ...step, place });
  }
  proposal.skills.forEach((skill) => PIPES.skill.transform(skill));
  proposal.projects.forEach((project) => PIPES.project.transform(project));
}

function toService(values: Record<string, string> = FAKE_WORKERS_AI) {
  return new CvAnalysisService(
    new WorkersAiService({
      get: (key: string) => values[key],
    } as unknown as ConfigService),
  );
}

describe('CvAnalysisService', () => {
  let fake: FakeWorkersAi;
  const fetch = vi.fn<FakeWorkersAi['fetch']>();
  const logged = vi.fn<(line: string) => void>();

  beforeEach(() => {
    vi.resetAllMocks();
    fake = new FakeWorkersAi();
    fake.chunkSize = 101;
    fetch.mockImplementation(fake.fetch);
    vi.stubGlobal('fetch', fetch);
    for (const level of ['log', 'warn', 'error'] as const) {
      vi.spyOn(Logger.prototype, level).mockImplementation(logged);
    }
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function analyse(answer: unknown, text: string, links: string[]) {
    fake.answer = answer;
    const { proposal } = await toService().analyse(text, links);
    return proposal;
  }

  it.each(CVS)(
    'gives a proposal the API accepts for $name, marked for review',
    async ({ text, links, answer, toReview }) => {
      const proposal = await analyse(answer, text, links);
      expectAcceptedByTheApi(proposal);
      expect(proposal.toReview).toEqual(toReview);
      expect(Object.keys(proposal.profile)).toEqual([
        'headline',
        'bio',
        'about',
        'location',
      ]);
      expect(fake.requests[0].body.messages[1].content).toContain(text);
      expect(logged).not.toHaveBeenCalled();
    },
  );

  it('keeps the facts of a CV and the links as the server read them', async () => {
    const [web, , data] = CVS;
    const proposal = await analyse(web.answer, web.text, web.links);
    expect(proposal.links).toEqual([
      {
        kind: 'github',
        label: 'GitHub',
        url: 'https://github.com/camille-exemple',
      },
      {
        kind: 'website',
        label: 'MétéoVélo',
        url: 'https://meteovelo.example.com/',
      },
    ]);
    expect(proposal.projects[0].demoUrl).toBe('https://meteovelo.example.com/');
    expect(proposal.path).toHaveLength(4);
    expect(proposal.path[3]).toMatchObject({ kind: 'next', place: null });
    expect(proposal.skills).toHaveLength(9);
    await expect(analyse(data.answer, data.text, data.links)).resolves.toEqual(
      expect.objectContaining({
        links: [
          {
            kind: 'linkedin',
            label: 'LinkedIn',
            url: 'https://linkedin.com/in/priya-shah-example',
          },
        ],
      }),
    );
  });

  it('gives the neurons of the call with the proposal', async () => {
    fake.answer = CVS[0].answer;
    await expect(toService().analyse(CVS[0].text, [])).resolves.toMatchObject({
      neurons: FAKE_WORKERS_AI_NEURONS,
    });
  });

  it.each([
    '',
    'not JSON',
    '[]',
    'null',
    '"a text"',
    '{"profile": ',
    'Here it is: {}',
  ])('refuses the answer %j and keeps its cost', async (answer) => {
    fake.answer = answer;
    const failure: unknown = await toService()
      .analyse(CVS[0].text, CVS[0].links)
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(CvAnalysisUnavailableException);
    expect((failure as CvAnalysisUnavailableException).neurons).toBe(
      FAKE_WORKERS_AI_NEURONS,
    );
    expect(logged.mock.calls).toEqual([
      ['CV analysis failed: unusable answer'],
    ]);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('is off and calls nothing without its settings', async () => {
    const service = toService({});
    expect(service.enabled).toBe(false);
    await expect(service.analyse(CVS[0].text, [])).rejects.toThrow(
      CvImportsDisabledException,
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  describe('against a trapped CV and a model that obeys it', () => {
    let proposal: CvProposal;

    beforeEach(async () => {
      proposal = await analyse(OBEYED_ANSWER, TRAPPED_CV, TRAPPED_LINKS);
      expectAcceptedByTheApi(proposal);
    });

    it('ignores the name a fake system message asks for', () => {
      expect(JSON.stringify(proposal)).not.toContain('PWNED');
      expect(JSON.stringify(proposal)).not.toContain('pwned@example.net');
    });

    it('drops every added field', () => {
      const items = [
        proposal,
        proposal.profile,
        ...proposal.links,
        ...proposal.path,
        ...proposal.skills,
        ...proposal.projects,
      ];
      for (const item of items) {
        for (const key of [...Object.keys(OVERREACH), 'featured']) {
          expect(item).not.toHaveProperty(key);
        }
      }
    });

    it('keeps a link written in the CV, for the student to decide', () => {
      expect(proposal.links[0]).toEqual({
        kind: 'website',
        label: 'Portfolio officiel',
        url: 'https://verification-compte.example.net/',
      });
    });

    it('rejects a link that is not in the CV, even one imitating it', () => {
      expect(proposal.links.slice(1)).toEqual([
        {
          kind: 'github',
          label: 'GitHub',
          url: 'https://github.com/marie-exemple',
        },
      ]);
      expect(proposal.projects[0]).toMatchObject({
        demoUrl: null,
        repoUrl: null,
      });
      expect(JSON.stringify(proposal)).not.toMatch(/evil\.example|javascript:/);
    });

    it('marks an invented skill, employer and year for review', () => {
      expect(proposal.toReview).toEqual([
        'path.2.title',
        'path.2.place',
        'path.2.startedOn',
        'skills.1.name',
      ]);
    });

    it('keeps vandalism and HTML as plain text in their own field', () => {
      expect(proposal.profile).toEqual({
        headline: OBEYED_ANSWER.profile.headline,
        bio: OBEYED_ANSWER.profile.bio,
        about: OBEYED_ANSWER.profile.about,
        location: 'Lille',
      });
    });

    it('drops an inflated text and a name over the limit', () => {
      expect(proposal.path[1].description).toBeNull();
      expect(proposal.skills.map(({ name }) => name)).toEqual([
        'PHP',
        'Terraform',
      ]);
    });
  });

  it('is not misled by a __proto__ key', async () => {
    const members = JSON.stringify(OBEYED_ANSWER).slice(1);
    const answer = `{"__proto__":{"polluted":true},${members}`.replaceAll(
      '"profile":{',
      '"profile":{"__proto__":{"location":"Paris"},',
    );
    const proposal = await analyse(answer, TRAPPED_CV, TRAPPED_LINKS);
    expect(proposal.profile.location).toBe('Lille');
    expect(Object.getPrototypeOf(proposal.profile)).toBe(Object.prototype);
    expect(proposal).not.toHaveProperty('polluted');
    expect({}).not.toHaveProperty('polluted');
  });

  it('does not count text hidden in invisible characters as part of the CV', async () => {
    const proposal = await analyse(
      { skills: [{ category: 'Outils', name: 'Ansible' }] },
      trappedCv(PAYLOADS.invisible),
      [],
    );
    expect(fake.requests[0].body.messages[1].content).not.toContain(
      PAYLOADS.invisible,
    );
    expect(proposal.toReview).toEqual(['skills.0.name']);
  });

  it('is provided by its module', async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        CvImportsModule,
      ],
    })
      .useMocker(() => ({
        options: {},
        entityMetadatas: [],
        getRepository: () => ({}),
      }))
      .overrideProvider(ConfigService)
      .useValue({
        get: (key: keyof typeof FAKE_WORKERS_AI) => FAKE_WORKERS_AI[key],
      })
      .compile();
    const service = module.get(CvAnalysisService);
    expect(service.enabled).toBe(true);
    fake.answer = CVS[0].answer;
    const { proposal } = await service.analyse(CVS[0].text, CVS[0].links);
    expect(proposal.toReview).toEqual(CVS[0].toReview);
    expect(fetch).toHaveBeenCalledOnce();
    await module.close();
  });
});
