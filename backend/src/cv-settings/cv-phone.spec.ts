import { InvalidCvPhoneException } from '../common/exceptions/cv-settings/invalid-cv-phone.exception.js';
import { readCvPhone } from './cv-phone.js';

describe('readCvPhone', () => {
  it.each([
    ['06 12 34 56 78', '06 12 34 56 78'],
    ['+33 (0)6.12.34.56.78', '+33 (0)6.12.34.56.78'],
    ['(+44) 20/7946-0958', '(+44) 20/7946-0958'],
    ['123456', '123456'],
    ['123456789012345', '123456789012345'],
    [' \u202e06\u00a012\u202f34\t\n56\u200b 78 ', '06 12 34 56 78'],
  ])('keeps %j as %j', (value, phone) => {
    expect(readCvPhone(value)).toBe(phone);
  });

  it.each([null, '', '   ', '\u200b\u2060', '\u00a0'])(
    'gives no phone for %j',
    (value) => {
      expect(readCvPhone(value)).toBeNull();
    },
  );

  it.each([
    '12345',
    '1234567890123456',
    'call 0612345678',
    '06 12 34 56 78 +',
    '33+612345678',
    '++33612345678',
    '06_12_34_56_78',
    '０６１２３４５６７８',
    '06\u000012345678',
    '<script>0612345678',
    '()()()()',
  ])('refuses %j without repeating it', (value) => {
    let refusal: unknown;
    try {
      readCvPhone(value);
    } catch (error) {
      refusal = error;
    }
    expect(refusal).toBeInstanceOf(InvalidCvPhoneException);
    expect((refusal as InvalidCvPhoneException).getResponse()).toEqual({
      message: 'Invalid field',
      field: 'phone',
    });
  });
});
