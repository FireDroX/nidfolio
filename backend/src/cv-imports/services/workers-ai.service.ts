import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CvAnalysisRateLimitedException } from '../../common/exceptions/cv-imports/cv-analysis-rate-limited.exception.js';
import { CvAnalysisUnavailableException } from '../../common/exceptions/cv-imports/cv-analysis-unavailable.exception.js';
import { CvImportsDisabledException } from '../../common/exceptions/cv-imports/cv-imports-disabled.exception.js';
import { CLOUDFLARE_AI_KEYS } from '../../common/variables.global.js';
import { type ReceivedAnswer, readAnswerStream } from '../answer-stream.js';
import {
  CALL_TIMEOUT_MS,
  MAX_OUTPUT_TOKENS,
  OUT_OF_CAPACITY_CODE,
  TEMPERATURE,
} from '../cv-imports.constants.js';
import type { ChatMessage } from '../cv-prompt.js';
import { readErrorCodes } from '../error-answer.js';
import { countNeurons } from '../neurons.js';

const WORKERS_AI_ACCOUNTS_URL = 'https://api.cloudflare.com/client/v4/accounts';

interface Settings {
  account: string;
  token: string;
  model: string;
}

@Injectable()
export class WorkersAiService {
  private readonly logger = new Logger(WorkersAiService.name);

  constructor(private readonly config: ConfigService) {}

  get enabled(): boolean {
    return this.settings() !== null;
  }

  get model(): string | null {
    return this.settings()?.model ?? null;
  }

  async ask(
    messages: ChatMessage[],
  ): Promise<{ answer: string; neurons: number }> {
    const settings = this.settings();
    if (settings === null) {
      throw new CvImportsDisabledException();
    }
    const received: ReceivedAnswer = { answer: '', usage: null };
    const sentCharacters = messages.reduce(
      (total, { content }) => total + content.length,
      0,
    );
    const spent = () =>
      countNeurons(
        settings.model,
        received.usage,
        sentCharacters,
        received.answer.length,
      );
    let response: Response;
    try {
      response = await this.send(settings, messages);
    } catch (error) {
      throw this.unavailable((error as Error).name, spent());
    }
    if (!response.ok) {
      const reason = `status ${response.status}`;
      if (response.status === 429) {
        const codes = await readErrorCodes(response.body);
        if (!codes.includes(OUT_OF_CAPACITY_CODE)) {
          this.log(reason);
          throw new CvAnalysisRateLimitedException(0);
        }
      } else {
        await response.body?.cancel().catch(() => undefined);
      }
      throw this.unavailable(reason, 0);
    }
    let problem: string | null;
    try {
      problem = response.body
        ? await readAnswerStream(response.body, received)
        : 'unusable answer';
    } catch (error) {
      problem = (error as Error).name;
    }
    if (problem !== null) {
      throw this.unavailable(problem, spent());
    }
    return { answer: received.answer, neurons: spent() };
  }

  private send(
    { account, token, model }: Settings,
    messages: ChatMessage[],
  ): Promise<Response> {
    return fetch(`${WORKERS_AI_ACCOUNTS_URL}/${account}/ai/run/${model}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages,
        max_tokens: MAX_OUTPUT_TOKENS,
        temperature: TEMPERATURE,
        chat_template_kwargs: { enable_thinking: false },
        stream: true,
        stream_options: { include_usage: true },
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
  }

  private unavailable(
    reason: string,
    neurons: number,
  ): CvAnalysisUnavailableException {
    this.log(reason);
    return new CvAnalysisUnavailableException(neurons);
  }

  private log(reason: string): void {
    this.logger.error(`Workers AI call failed: ${reason}`);
  }

  private settings(): Settings | null {
    const [account, token, model] = CLOUDFLARE_AI_KEYS.map((key) =>
      this.config.get<string>(key)?.trim(),
    );
    return account && token && model ? { account, token, model } : null;
  }
}
