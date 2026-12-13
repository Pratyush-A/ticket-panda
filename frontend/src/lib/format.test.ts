import { describe, expect, it } from 'vitest';
import { categoryLabel, formatPaise, formatStart, seatsLabel } from './format';

describe('formatPaise', () => {
  it('shows rupees with Indian digit grouping, and drops .00', () => {
    expect(formatPaise(0)).toBe('Free');
    expect(formatPaise(50_000)).toBe('₹500');
    expect(formatPaise(12_345_600)).toBe('₹1,23,456');
  });
  it('keeps paise when there are any', () => {
    expect(formatPaise(50_050)).toBe('₹500.50');
  });
});

describe('categoryLabel', () => {
  it('shows a readable name, never the raw code', () => {
    expect(categoryLabel('concert')).toBe('Concert');
    expect(categoryLabel('theatre')).toBe('Theatre');
  });
});

describe('seatsLabel', () => {
  it('says sold out, few left, or how many', () => {
    expect(seatsLabel(0)).toBe('Sold out');
    expect(seatsLabel(1)).toBe('Only 1 seat left');
    expect(seatsLabel(7)).toBe('Only 7 seats left');
    expect(seatsLabel(250)).toBe('250 seats');
  });
});

describe('formatStart', () => {
  it('formats in the viewer\'s own time zone, with the zone named', () => {
    const text = formatStart('2026-12-25T13:00:00Z', 'en-IN', 'Asia/Kolkata');
    expect(text).toMatch(/25 Dec/);
    expect(text).toMatch(/6:30\s?pm/i);
    expect(text).toMatch(/IST|GMT\+5:30/);
  });
});

import { formatReference } from './format';

describe('formatReference', () => {
  it('turns a booking id into a reference to quote at the door', () => {
    expect(formatReference(7)).toBe('TP-000007');
    expect(formatReference(123456)).toBe('TP-123456');
  });
});
