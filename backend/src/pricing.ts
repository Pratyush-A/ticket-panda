/** A group price: this many tickets, bought together, cost this much in total (whole paise). */
export interface GroupPrice {
  tickets: number;
  totalPaise: number;
}

/**
 * The lowest total for `tickets` tickets: single tickets and group prices can be mixed, and the
 * cheapest mix wins. For example, with 2 for 570, 3 for 850 and 1 for 300, ten tickets cost
 * 3 + 3 + 2 + 2 = 2,840, not ten singles at 3,000.
 *
 * Works from 0 up to `tickets`: best[n] is the cheapest way to buy exactly n, so each step only
 * looks back at cheaper, smaller answers already worked out.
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

/** The most tickets one booking can hold: the largest group size, or no limit when a section has no group prices. */
export function maxTicketsPerBooking(groups: GroupPrice[]): number | null {
  return groups.length ? Math.max(...groups.map((g) => g.tickets)) : null;
}
