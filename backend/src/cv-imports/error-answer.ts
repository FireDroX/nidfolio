import { MAX_ERROR_BYTES } from './cv-imports.constants.js';

interface ErrorAnswer {
  errors: { code?: unknown }[];
}

export async function readErrorCodes(
  body: ReadableStream<Uint8Array> | null,
): Promise<unknown[]> {
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    for await (const chunk of body ?? []) {
      received += chunk.byteLength;
      if (received > MAX_ERROR_BYTES) {
        return [];
      }
      chunks.push(chunk);
    }
    const answer = JSON.parse(Buffer.concat(chunks).toString()) as ErrorAnswer;
    return answer.errors.map((error) => error.code);
  } catch {
    return [];
  }
}
