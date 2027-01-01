import { InvalidCvPhoneException } from '../common/exceptions/cv-settings/invalid-cv-phone.exception.js';
import {
  CV_PHONE_MAX_DIGITS,
  CV_PHONE_MIN_DIGITS,
} from './cv-settings.constants.js';

const PHONE_CHARACTERS = /^(?:\(?\+)?[\d ()./-]*$/;

export function readCvPhone(value: string | null): string | null {
  const phone = (value ?? '')
    .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!phone) {
    return null;
  }
  const digits = phone.replace(/\D/g, '').length;
  if (
    !PHONE_CHARACTERS.test(phone) ||
    digits < CV_PHONE_MIN_DIGITS ||
    digits > CV_PHONE_MAX_DIGITS
  ) {
    throw new InvalidCvPhoneException();
  }
  return phone;
}
