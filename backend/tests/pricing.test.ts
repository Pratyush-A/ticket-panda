import { describe, expect, it } from 'vitest';
import { cheapestTotal } from '../src/pricing.js';

// 1 ticket ₹300, 2 for ₹570, 3 for ₹850, 4 for ₹1,150 (in paise).
const single = 30_000;
const groups = [
  { tickets: 2, totalPaise: 57_000 },
  { tickets: 3, totalPaise: 85_000 },
  { tickets: 4, totalPaise: 115_000 },
];

describe('cheapestTotal', () => {
  it.each([
    [1, 30_000],
    [2, 57_000],
    [3, 85_000],
    [4, 114_000], // two groups of 2 beat the 4-ticket price
    [5, 142_000], // 3 + 2
    [10, 284_000], // 3 + 3 + 2 + 2
  ])('prices %i tickets at %i paise', (tickets, total) => {
    expect(cheapestTotal(tickets, single, groups)).toBe(total);
  });

  it('is just the single price times the count when there are no group prices', () => {
    expect(cheapestTotal(7, 10_000, [])).toBe(70_000);
  });

  it('never charges more than buying one by one', () => {
    expect(cheapestTotal(2, 1_000, [{ tickets: 2, totalPaise: 5_000 }])).toBe(2_000);
  });

  it('does not depend on the order the group prices are listed in', () => {
    expect(cheapestTotal(10, single, [...groups].reverse())).toBe(284_000);
  });
});
