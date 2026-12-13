import { HttpError } from '../common/errors.js';

const DEFAULT_COUNTRY_CODE = '91';
const INVALID = 'Enter a valid mobile number, with the country code if it is not an Indian number';

/**
 * Turns whatever was typed into digits with the country code, the form WhatsApp wants:
 * spaces, dashes and brackets go, a leading + or 00 goes, and a bare 10-digit number is taken as Indian.
 */
export function normalizePhone(raw: string): string {
  let value = raw.trim().replace(/[\s\-().]/g, '');
  if (value.startsWith('+')) value = value.slice(1);
  else if (value.startsWith('00')) value = value.slice(2);
  if (!/^\d+$/.test(value)) throw new HttpError(400, 'Please fix the highlighted fields', { phone: INVALID });
  if (value.length === 10) value = DEFAULT_COUNTRY_CODE + value;
  if (value.length < 8 || value.length > 15 || value.startsWith('0')) {
    throw new HttpError(400, 'Please fix the highlighted fields', { phone: INVALID });
  }
  return value;
}
