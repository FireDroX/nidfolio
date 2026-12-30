export const FAKE_WORKERS_AI = {
  CLOUDFLARE_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
  CLOUDFLARE_AI_TOKEN: 'fake-workers-ai-token',
  CLOUDFLARE_AI_MODEL: '@cf/google/gemma-4-26b-a4b-it',
};

export const FAKE_WORKERS_AI_NEURONS = 42.5;

export interface FakeWorkersAiRequest {
  url: string;
  init: RequestInit;
  body: {
    messages: { role: string; content: string }[];
    [key: string]: unknown;
  };
}

type Outage =
  { status: number; code?: number } | 'network' | 'silent' | 'stalled';

const PIECE_LENGTH = 12;

function event(data: unknown): string {
  return `data: ${JSON.stringify(data)}`;
}

function delta(fields: Record<string, unknown>): string {
  return event({ choices: [{ delta: fields }] });
}

export class FakeWorkersAi {
  answer: unknown = {};
  raw: string | null = null;
  endless: string | null = null;
  outage: Outage | null = null;
  usage: Record<string, unknown> | null = {
    prompt_tokens: 1000,
    completion_tokens: 500,
    neurons: FAKE_WORKERS_AI_NEURONS,
  };
  chunkSize = 7;
  cancelled = false;
  readonly requests: FakeWorkersAiRequest[] = [];

  constructor(private readonly settings = FAKE_WORKERS_AI) {}

  get url(): string {
    const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_AI_MODEL } = this.settings;
    return `https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/ai/run/${CLOUDFLARE_AI_MODEL}`;
  }

  readonly fetch = (url: string, init: RequestInit): Promise<Response> => {
    if (url !== this.url) {
      return Promise.reject(new Error('unexpected URL'));
    }
    this.requests.push({
      url,
      init,
      body: JSON.parse(init.body as string) as FakeWorkersAiRequest['body'],
    });
    const signal = init.signal!;
    if (this.outage === 'network') {
      return Promise.reject(
        new TypeError(
          `invalid header Bearer ${this.settings.CLOUDFLARE_AI_TOKEN}`,
        ),
      );
    }
    if (this.outage === 'silent') {
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason as Error));
      });
    }
    if (this.outage === 'stalled') {
      return Promise.resolve(new Response(this.stalledStream(signal)));
    }
    if (this.outage !== null) {
      const { status, code } = this.outage;
      return Promise.resolve(
        this.raw === null && this.endless === null
          ? Response.json(
              { errors: [{ code, message: 'detail from Cloudflare' }] },
              { status },
            )
          : new Response(this.body(), { status }),
      );
    }
    return Promise.resolve(new Response(this.body()));
  };

  private body(): ReadableStream<Uint8Array> {
    return this.endless === null
      ? this.stream(this.raw ?? this.events())
      : this.endlessStream(this.endless);
  }

  private events(): string {
    const answer =
      typeof this.answer === 'string'
        ? this.answer
        : JSON.stringify(this.answer);
    const characters = Array.from(answer);
    const lines = [
      ': keep-alive',
      delta({ role: 'assistant', content: null }),
      delta({ reasoning_content: 'thinking that is never part of the answer' }),
    ];
    for (let index = 0; index < characters.length; index += PIECE_LENGTH) {
      const piece = characters.slice(index, index + PIECE_LENGTH).join('');
      lines.push(delta({ content: piece }));
    }
    if (this.usage !== null) {
      lines.push(event({ response: '', usage: this.usage }));
    }
    lines.push('data: [DONE]');
    return lines
      .map((line, index) => `${line}${index % 2 ? '\r\n\r\n' : '\n\n'}`)
      .join('');
  }

  private stream(text: string): ReadableStream<Uint8Array> {
    const bytes = new TextEncoder().encode(text);
    let sent = 0;
    return new ReadableStream({
      pull: (controller) => {
        if (sent >= bytes.length) {
          controller.close();
          return;
        }
        controller.enqueue(bytes.slice(sent, sent + this.chunkSize));
        sent += this.chunkSize;
      },
      cancel: () => {
        this.cancelled = true;
      },
    });
  }

  private endlessStream(text: string): ReadableStream<Uint8Array> {
    const bytes = new TextEncoder().encode(text);
    return new ReadableStream({
      pull: (controller) => controller.enqueue(bytes.slice()),
      cancel: () => {
        this.cancelled = true;
      },
    });
  }

  private stalledStream(signal: AbortSignal): ReadableStream<Uint8Array> {
    const first = `${delta({ content: '{"profile":' })}\n\n`;
    return new ReadableStream({
      start: (controller) => {
        controller.enqueue(new TextEncoder().encode(first));
        signal.addEventListener('abort', () =>
          controller.error(signal.reason as Error),
        );
      },
    });
  }
}
