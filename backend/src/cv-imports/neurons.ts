export interface ReportedUsage {
  neurons?: unknown;
  prompt_tokens?: unknown;
  completion_tokens?: unknown;
}

interface Price {
  input: number;
  output: number;
}

const CHARACTERS_PER_TOKEN = 3;

const NEURONS_PER_MILLION_TOKENS: Partial<Record<string, Price>> = {
  '@cf/google/gemma-4-26b-a4b-it': { input: 9091, output: 27273 },
};

const HIGHEST_PRICE: Price = { input: 127273, output: 606061 };

function isAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function countNeurons(
  model: string,
  usage: ReportedUsage | null,
  sentCharacters: number,
  receivedCharacters: number,
): number {
  if (isAmount(usage?.neurons)) {
    return usage.neurons;
  }
  const tokens = (reported: unknown, characters: number) =>
    isAmount(reported)
      ? reported
      : Math.ceil(characters / CHARACTERS_PER_TOKEN);
  const { input, output } = NEURONS_PER_MILLION_TOKENS[model] ?? HIGHEST_PRICE;
  return (
    (tokens(usage?.prompt_tokens, sentCharacters) * input +
      tokens(usage?.completion_tokens, receivedCharacters) * output) /
    1_000_000
  );
}
