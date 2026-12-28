import { parseBugsinkDsn } from './bugsink-dsn.js';

describe('parseBugsinkDsn', () => {
  it.each([
    ['http://abc123@localhost:8000/1', 'http://localhost:8000/api/1/envelope/'],
    ['http://abc123@bugsink:8000/12', 'http://bugsink:8000/api/12/envelope/'],
    [
      'https://abc123:secret@errors.example.org/track/er/3',
      'https://errors.example.org/track/er/api/3/envelope/',
    ],
  ])('reads %s', (value, endpoint) => {
    expect(parseBugsinkDsn(value)).toEqual({ endpoint, publicKey: 'abc123' });
  });

  it.each([
    'not a dsn',
    'ftp://abc123@localhost/1',
    'http://localhost:8000/1',
    'http://abc-123@localhost:8000/1',
    'http://abc%20123@localhost:8000/1',
    `http://${'a'.repeat(65)}@localhost:8000/1`,
    'http://abc123@localhost:8000',
    'http://abc123@localhost:8000/1/',
    'http://abc123@localhost:8000/project',
  ])('refuses %s', (value) => {
    expect(parseBugsinkDsn(value)).toBeNull();
  });
});
