import { describe, expect, it } from 'vitest';
import { cheapestTotal } from './pricing';

// 1 ticket ₹300, 2 for ₹570, 3 for ₹850, 4 for ₹1,150 (paise). Same cases as the server's test.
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
    [4, 114_000],
    [5, 142_000],
    [10, 284_000],
  ])('prices %i tickets at %i paise', (tickets, total) => {
    expect(cheapestTotal(tickets, 30_000, groups)).toBe(total);
  });

  it('is the single price times the count with no group prices', () => {
    expect(cheapestTotal(7, 10_000, [])).toBe(70_000);
  });
});
