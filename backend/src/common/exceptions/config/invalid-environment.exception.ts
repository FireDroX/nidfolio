const SECRET_GENERATION_HINT =
  'Create the .env file with generated secrets: pnpm run env:init';

export class InvalidEnvironmentException extends Error {
  constructor(readonly problems: string[]) {
    super(
      [
        'Invalid environment configuration, refusing to start:',
        ...problems.map((problem) => `  - ${problem}`),
        SECRET_GENERATION_HINT,
      ].join('\n'),
    );
    this.name = 'InvalidEnvironmentException';
  }
}
