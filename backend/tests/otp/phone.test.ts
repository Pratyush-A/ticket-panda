import { describe, expect, it } from 'vitest';
import { normalizePhone } from '../../src/otp/phone.js';

describe('normalizePhone', () => {
  it.each([
    ['+919876543210', '919876543210'],
    ['+91 98765-43210', '919876543210'],
    ['(+91) 98765 43210', '919876543210'],
    ['00919876543210', '919876543210'],
    ['9876543210', '919876543210'],
    ['+14155550123', '14155550123'],
  ])('turns %s into %s', (raw, digits) => {
    expect(normalizePhone(raw)).toBe(digits);
  });

  it.each(['', '12345', '+91 98765 4321x', 'hello', '1234567890123456', '+', '0000'])('rejects %j', (raw) => {
    expect(() => normalizePhone(raw)).toThrowError(expect.objectContaining({ status: 400, fields: { phone: expect.any(String) } }));
  });
});
