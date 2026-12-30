import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import {
  FAKE_WORKERS_AI,
  FAKE_WORKERS_AI_NEURONS,
  FakeWorkersAi,
} from '../../../test/support/fake-workers-ai.js';
import { CvAnalysisRateLimitedException } from '../../common/exceptions/cv-imports/cv-analysis-rate-limited.exception.js';
import { CvAnalysisUnavailableException } from '../../common/exceptions/cv-imports/cv-analysis-unavailable.exception.js';
import { CvImportsDisabledException } from '../../common/exceptions/cv-imports/cv-imports-disabled.exception.js';
import { MAX_ANSWER_LENGTH } from '../cv-imports.constants.js';
import type { ChatMessage } from '../cv-prompt.js';
import { WorkersAiService } from './workers-ai.service.js';

const TOKEN = FAKE_WORKERS_AI.CLOUDFLARE_AI_TOKEN;
const CV_TEXT = 'text of the CV of Camille';
const ANSWER = 'answer about Camille';
const MESSAGES: ChatMessage[] = [
  { role: 'system', content: 's'.repeat(2000) },
  { role: 'user', content: CV_TEXT.padEnd(1000, ' ') },
];

const SMALL_MODEL_INPUT = 9091;
const SMALL_MODEL_OUTPUT = 27273;
const perMillion = (neurons: number) => neurons / 1_000_000;

function toService(values: Record<string, string> = FAKE_WORKERS_AI) {
  return new WorkersAiService({
    get: (key: string) => values[key],
  } as unknown as ConfigService);
}

async function failureOf(promise: Promise<unknown>) {
  return promise.then(
    () => {
      throw new Error('expected a failure');
    },
    (error: unknown) => error as CvAnalysisUnavailableException,
  );
}

describe('WorkersAiService', () => {
  let fake: FakeWorkersAi;
  const fetch = vi.fn<FakeWorkersAi['fetch']>();
  const logged = vi.fn<(line: string) => void>();

  beforeEach(() => {
    vi.resetAllMocks();
    fake = new FakeWorkersAi();
    fake.answer = ANSWER;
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

  function expectOneQuietLine(reason: string): void {
    expect(logged.mock.calls).toEqual([[`Workers AI call failed: ${reason}`]]);
  }

  it.each(Object.keys(FAKE_WORKERS_AI))(
    'is off and calls nothing without %s',
    async (key) => {
      for (const value of [undefined, '  ']) {
        const service = toService({
          ...FAKE_WORKERS_AI,
          [key]: value as string,
        });
        expect(service.enabled).toBe(false);
        await expect(service.ask(MESSAGES)).rejects.toThrow(
          CvImportsDisabledException,
        );
      }
      expect(toService({}).enabled).toBe(false);
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it('sends one request with thinking off, a token limit and a time limit', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const spaced = Object.fromEntries(
      Object.entries(FAKE_WORKERS_AI).map(([key, value]) => [
        key,
        ` ${value} `,
      ]),
    );
    const service = toService(spaced);
    expect(service.enabled).toBe(true);
    await expect(service.ask(MESSAGES)).resolves.toEqual({
      answer: ANSWER,
      neurons: FAKE_WORKERS_AI_NEURONS,
    });
    expect(fetch).toHaveBeenCalledOnce();
    expect(timeout).toHaveBeenCalledWith(120_000);
    const [{ url, init, body }] = fake.requests;
    expect(url).toBe(
      'https://api.cloudflare.com/client/v4/accounts/0123456789abcdef0123456789abcdef/ai/run/@cf/google/gemma-4-26b-a4b-it',
    );
    expect(init.method).toBe('POST');
    expect(init.redirect).toBe('error');
    expect(init.signal).toBe(timeout.mock.results[0].value);
    expect(init.headers).toEqual({
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
    });
    expect(body).toEqual({
      messages: MESSAGES,
      max_tokens: 8000,
      temperature: 0.2,
      chat_template_kwargs: { enable_thinking: false },
      stream: true,
      stream_options: { include_usage: true },
    });
    expect(logged).not.toHaveBeenCalled();
  });

  it.each([1, 3, 100_000])(
    'reads an answer cut every %d bytes, inside a character too',
    async (chunkSize) => {
      fake.answer = 'Étudiante à Liège, « développeuse » 🚲';
      fake.chunkSize = chunkSize;
      const { answer } = await toService().ask(MESSAGES);
      expect(answer).toBe(fake.answer);
    },
  );

  it('reads the response field, and a last line without a line break', async () => {
    fake.raw = [
      'event: message',
      'data:{"response":"Ly"}',
      'data: {"response":"on","usage":null}',
      'data: {"choices":[],"response":12}',
      'data: null',
      'data: {"response":"","usage":{"neurons":3}}',
    ].join('\n');
    await expect(toService().ask(MESSAGES)).resolves.toEqual({
      answer: 'Lyon',
      neurons: 3,
    });
  });

  it.each([
    [500, CvAnalysisUnavailableException, 'cv_analysis_unavailable'],
    [403, CvAnalysisUnavailableException, 'cv_analysis_unavailable'],
    [429, CvAnalysisRateLimitedException, 'cv_analysis_rate_limited'],
  ])(
    'consumes nothing when Cloudflare answers %d, without asking again',
    async (status, type, code) => {
      fake.outage = { status };
      const failure = await failureOf(toService().ask(MESSAGES));
      expect(failure).toBeInstanceOf(type);
      expect(failure.neurons).toBe(0);
      expect(failure.getStatus()).toBe(503);
      expect(failure.getResponse()).toEqual({
        message: expect.any(String) as string,
        code,
      });
      expect(failure.cause).toBeUndefined();
      expect(fetch).toHaveBeenCalledOnce();
      expectOneQuietLine(`status ${status}`);
    },
  );

  it.each([
    ['its daily allocation is used up', 3036, CvAnalysisRateLimitedException],
    ['it is out of capacity', 3040, CvAnalysisUnavailableException],
  ])(
    'tells from the code of a 429 that %s, without logging the body',
    async (_, code, type) => {
      fake.outage = { status: 429, code };
      const failure = await failureOf(toService().ask(MESSAGES));
      expect(failure).toBeInstanceOf(type);
      expect(failure.neurons).toBe(0);
      expectOneQuietLine('status 429');
    },
  );

  it.each([
    ['is not JSON', '{"errors":[{"code":3040}'],
    ['has no list of errors', '{"errors":{"code":3040}}'],
    ['is null', 'null'],
    ['is empty', ''],
  ])(
    'takes a 429 whose body %s for the end of the allocation',
    async (_, body) => {
      fake.outage = { status: 429 };
      fake.raw = body;
      await expect(toService().ask(MESSAGES)).rejects.toThrow(
        CvAnalysisRateLimitedException,
      );
      expectOneQuietLine('status 429');
    },
  );

  it('stops reading the body of a 429 over the limit and cancels it', async () => {
    fake.outage = { status: 429 };
    fake.endless = '{"errors":[{"code":3040}]}'.padEnd(1024, ' ');
    await expect(toService().ask(MESSAGES)).rejects.toThrow(
      CvAnalysisRateLimitedException,
    );
    expect(fake.cancelled).toBe(true);
    expectOneQuietLine('status 429');
  });

  it('reads the body of a 429 up to 16 KiB', async () => {
    const body = '{"errors":[{"code":3040}]}';
    fake.outage = { status: 429 };
    fake.chunkSize = 4096;
    fake.raw = body.padEnd(16 * 1024, ' ');
    await expect(toService().ask(MESSAGES)).rejects.toThrow(
      CvAnalysisUnavailableException,
    );
    fake.raw = body.padEnd(16 * 1024 + 1, ' ');
    await expect(toService().ask(MESSAGES)).rejects.toThrow(
      CvAnalysisRateLimitedException,
    );
  });

  it('takes a 429 without a body for the end of the allocation', async () => {
    fetch.mockResolvedValue(new Response(null, { status: 429 }));
    await expect(toService().ask(MESSAGES)).rejects.toThrow(
      CvAnalysisRateLimitedException,
    );
  });

  it('names its model only when it is on', () => {
    expect(toService().model).toBe(FAKE_WORKERS_AI.CLOUDFLARE_AI_MODEL);
    expect(
      toService({ ...FAKE_WORKERS_AI, CLOUDFLARE_AI_TOKEN: '' }).model,
    ).toBeNull();
  });

  const estimatedInput = Math.ceil(3000 / 3) * SMALL_MODEL_INPUT;

  it('estimates what was sent after a network failure, without its message', async () => {
    fake.outage = 'network';
    const failure = await failureOf(toService().ask(MESSAGES));
    expect(failure).toBeInstanceOf(CvAnalysisUnavailableException);
    expect(failure.neurons).toBeCloseTo(perMillion(estimatedInput));
    expect(failure.cause).toBeUndefined();
    expect(fetch).toHaveBeenCalledOnce();
    expectOneQuietLine('TypeError');
  });

  it.each([
    ['silent', 0],
    ['stalled', '{"profile":'.length],
  ] as const)(
    'gives up after the time limit on a %s service',
    async (outage, received) => {
      const limit = new AbortController();
      const timeout = vi
        .spyOn(AbortSignal, 'timeout')
        .mockReturnValue(limit.signal);
      fake.outage = outage;
      const failing = failureOf(toService().ask(MESSAGES));
      await new Promise((resolve) => setImmediate(resolve));
      limit.abort(new DOMException(TOKEN, 'TimeoutError'));
      const failure = await failing;
      expect(timeout).toHaveBeenCalledWith(120_000);
      expect(failure).toBeInstanceOf(CvAnalysisUnavailableException);
      expect(failure.neurons).toBeCloseTo(
        perMillion(
          estimatedInput + Math.ceil(received / 3) * SMALL_MODEL_OUTPUT,
        ),
      );
      expectOneQuietLine('TimeoutError');
    },
  );

  it.each([
    ['a data line that is not JSON', `data: {"response":"${ANSWER}`],
    ['an empty data line', 'data:\n'],
  ])('refuses %s', async (_, line) => {
    fake.raw = `data: {"response":"${ANSWER}","usage":{"neurons":7}}\n${line}\n`;
    const failure = await failureOf(toService().ask(MESSAGES));
    expect(failure).toBeInstanceOf(CvAnalysisUnavailableException);
    expect(failure.neurons).toBe(7);
    expectOneQuietLine('unusable answer');
  });

  it('refuses a success without a body', async () => {
    fetch.mockResolvedValue(new Response(null));
    await expect(toService().ask(MESSAGES)).rejects.toThrow(
      CvAnalysisUnavailableException,
    );
    expectOneQuietLine('unusable answer');
  });

  it.each([
    ['an answer without end', `data: {"response":"${'x'.repeat(1000)}"}\n`],
    ['a stream without end', `: ${'x'.repeat(1000)}\n`],
    ['a line without end', 'x'.repeat(1024)],
  ])('stops reading %s and cancels it', async (_, chunk) => {
    fake.endless = chunk;
    await expect(toService().ask(MESSAGES)).rejects.toThrow(
      CvAnalysisUnavailableException,
    );
    expect(fake.cancelled).toBe(true);
    expectOneQuietLine('answer too large');
  });

  it('refuses a whole line over the limit', async () => {
    fake.raw = `: ${'x'.repeat(64 * 1024)}\ndata: {"response":"a"}\n`;
    fake.chunkSize = fake.raw.length;
    await expect(toService().ask(MESSAGES)).rejects.toThrow(
      CvAnalysisUnavailableException,
    );
    expectOneQuietLine('answer too large');
  });

  it('accepts an answer at the limit and refuses one character more', async () => {
    fake.chunkSize = 4096;
    fake.answer = 'x'.repeat(MAX_ANSWER_LENGTH);
    const { answer } = await toService().ask(MESSAGES);
    expect(answer).toHaveLength(MAX_ANSWER_LENGTH);
    fake.answer = 'x'.repeat(MAX_ANSWER_LENGTH + 1);
    await expect(toService().ask(MESSAGES)).rejects.toThrow(
      CvAnalysisUnavailableException,
    );
    expectOneQuietLine('answer too large');
  });

  it.each([
    ['the neurons of the answer', { neurons: 0, prompt_tokens: 9 }, 0],
    [
      'the tokens without neurons',
      { prompt_tokens: 1200, completion_tokens: 800 },
      perMillion(1200 * SMALL_MODEL_INPUT + 800 * SMALL_MODEL_OUTPUT),
    ],
    [
      'the tokens when the neurons are negative',
      { neurons: -1, prompt_tokens: 1200, completion_tokens: 800 },
      perMillion(1200 * SMALL_MODEL_INPUT + 800 * SMALL_MODEL_OUTPUT),
    ],
    [
      'an estimate for a missing count',
      { neurons: '5', prompt_tokens: 1200 },
      perMillion(
        1200 * SMALL_MODEL_INPUT +
          Math.ceil(ANSWER.length / 3) * SMALL_MODEL_OUTPUT,
      ),
    ],
    [
      'an estimate without usage',
      null,
      perMillion(
        estimatedInput + Math.ceil(ANSWER.length / 3) * SMALL_MODEL_OUTPUT,
      ),
    ],
  ])('counts %s', async (_, usage, neurons) => {
    fake.usage = usage;
    const result = await toService().ask(MESSAGES);
    expect(result.neurons).toBeCloseTo(neurons);
  });

  it('counts an unknown model at the highest prices', async () => {
    const settings = {
      ...FAKE_WORKERS_AI,
      CLOUDFLARE_AI_MODEL: '@cf/example/new-model',
    };
    fake = new FakeWorkersAi(settings);
    fake.usage = { prompt_tokens: 1000, completion_tokens: 2000 };
    fetch.mockImplementation(fake.fetch);
    const { neurons } = await toService(settings).ask(MESSAGES);
    expect(neurons).toBeCloseTo(perMillion(1000 * 127273 + 2000 * 606061));
  });
});
