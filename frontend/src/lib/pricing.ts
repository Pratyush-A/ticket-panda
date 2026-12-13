import type { Section } from '../api/types';

/**
 * The price per ticket for a booking of this size: the biggest group price the order qualifies for,
 * or the single-ticket price. This only previews the total; the server works out the real one.
 */
export function unitPrice(section: Section, tickets: number): number {
  const tier = [...section.groupPrices].filter((g) => g.minTickets <= tickets).sort((a, b) => b.minTickets - a.minTickets)[0];
  return tier ? tier.pricePaise : section.pricePaise;
}
