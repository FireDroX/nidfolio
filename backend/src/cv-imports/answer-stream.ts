import {
  MAX_ANSWER_LENGTH,
  MAX_LINE_LENGTH,
  MAX_STREAM_BYTES,
} from './cv-imports.constants.js';
import type { ReportedUsage } from './neurons.js';

export interface ReceivedAnswer {
  answer: string;
  usage: ReportedUsage | null;
}

export type StreamProblem = 'answer too large' | 'unusable answer';

interface Chunk {
  choices?: { delta?: { content?: unknown } }[];
  response?: unknown;
  usage?: unknown;
}

function readLine(
  line: string,
  received: ReceivedAnswer,
): StreamProblem | null {
  if (line.length > MAX_LINE_LENGTH) {
    return 'answer too large';
  }
  if (!line.startsWith('data:')) {
    return null;
  }
  const data = line.slice('data:'.length).trim();
  if (data === '[DONE]') {
    return null;
  }
  let chunk: Chunk | null;
  try {
    chunk = JSON.parse(data) as Chunk | null;
  } catch {
    return 'unusable answer';
  }
  const content = chunk?.choices?.[0]?.delta?.content ?? chunk?.response;
  if (typeof content === 'string') {
    received.answer += content;
  }
  if (typeof chunk?.usage === 'object' && chunk.usage !== null) {
    received.usage = chunk.usage;
  }
  return received.answer.length > MAX_ANSWER_LENGTH ? 'answer too large' : null;
}

export async function readAnswerStream(
  body: ReadableStream<Uint8Array>,
  received: ReceivedAnswer,
): Promise<StreamProblem | null> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let pending = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        return readLine(pending + decoder.decode(), received);
      }
      bytes += value.byteLength;
      if (bytes > MAX_STREAM_BYTES) {
        return 'answer too large';
      }
      const lines = (pending + decoder.decode(value, { stream: true })).split(
        '\n',
      );
      pending = lines.pop()!;
      for (const line of lines) {
        const problem = readLine(line.replace(/\r$/, ''), received);
        if (problem !== null) {
          return problem;
        }
      }
      if (pending.length > MAX_LINE_LENGTH) {
        return 'answer too large';
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
