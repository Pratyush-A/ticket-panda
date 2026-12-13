import type { GroupPrice } from '../api/types';

/**
 * The lowest total for `tickets` tickets, mixing group prices and single tickets (3 + 3 + 2 + 2 for ten, say).
 * This is the same sum the server does when you book; here it only previews the total.
 */
export function cheapestTotal(tickets: number, singlePaise: number, groups: GroupPrice[]): number {
  const best: number[] = [0];
  for (let n = 1; n <= tickets; n++) {
    let cost = best[n - 1]! + singlePaise;
    for (const g of groups) {
      if (g.tickets <= n) cost = Math.min(cost, best[n - g.tickets]! + g.totalPaise);
    }
    best[n] = cost;
  }
  return best[tickets]!;
}
