import { SchemaValidationPipe } from './schema-validation.pipe.js';

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['name'],
  properties: {
    name: { type: 'string', maxLength: 5 },
    tags: { type: 'array', items: { type: 'string' } },
  },
};

describe('SchemaValidationPipe', () => {
  const pipe = new SchemaValidationPipe(SCHEMA);

  function refusal(value: unknown): unknown {
    try {
      pipe.transform(value);
    } catch (error) {
      return (error as { getResponse(): unknown }).getResponse();
    }
    return null;
  }

  it('returns a valid value unchanged', () => {
    const value = { name: 'abcde' };
    expect(pipe.transform(value)).toBe(value);
  });

  it.each([
    [{ name: 'a', userId: 1 }, 'Unknown field', 'userId'],
    [{}, 'Missing field', 'name'],
    [undefined, 'Missing field', 'name'],
    [{ name: 'abcdef' }, 'Invalid field', 'name'],
    [{ name: 1 }, 'Invalid field', 'name'],
    [{ name: null }, 'Invalid field', 'name'],
    [{ name: ['a'] }, 'Invalid field', 'name'],
    [{ name: 'a', tags: ['a', 2] }, 'Invalid field', 'tags'],
  ])('names the field of %j', (value, message, field) => {
    expect(refusal(value)).toEqual({ message, field });
  });

  it.each([[[]], [null], ['name'], [3]])(
    'refuses %j without naming a field',
    (value) => {
      expect(refusal(value)).toEqual({ message: 'Invalid request' });
    },
  );
});
