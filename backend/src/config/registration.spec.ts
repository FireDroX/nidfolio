import { ConfigService } from '@nestjs/config';
import { isRegistrationOpen } from './registration.js';

describe('isRegistrationOpen', () => {
  it.each([
    [undefined, true],
    ['', true],
    ['open', true],
    ['closed', false],
    [' closed ', false],
  ])('reads %j as %s', (value, open) => {
    const config = new ConfigService({ REGISTRATION: value });
    expect(isRegistrationOpen(config)).toBe(open);
  });
});
