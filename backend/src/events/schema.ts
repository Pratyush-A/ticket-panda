import { z } from 'zod';
import { cheapestTotal } from '../pricing.js';
import { watchUrl, youtubeId } from '../youtube.js';
import { LAYER_COUNT, SCREENS, SEATS_PER_LAYER, SEAT_NAME } from '../halls.js';

export const CATEGORIES = ['concert', 'conference', 'sports', 'theatre', 'movie'] as const;

export const STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh',
  'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha',
  'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh',
  'Lakshadweep', 'Puducherry',
] as const;

export const MAX_THUMBNAIL_BYTES = 300_000;
const MAX_SECTIONS = 10;
const MAX_GROUP_PRICES = 5;

const text = (label: string, max = 200) => z.string().trim().min(1, `${label} is required`).max(max);
const optionalText = z.string().trim().max(200).default('');
const whole = (label: string) => z.number({ error: `${label} must be a whole number` }).int(`${label} must be a whole number`).min(0, `${label} cannot be negative`);
export const when = z.iso.datetime({ offset: true, error: 'Use a date and time like 2026-12-25T18:30:00Z' });

const venue = z.object({
  name: text('Venue name'),
  addressLine1: text('Address line 1'),
  addressLine2: optionalText,
  addressLine3: optionalText,
  city: text('City', 100),
  state: z.enum(STATES, { error: 'Choose a state from the list' }),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a 6-digit pincode'),
});

const groupPrice = z.object({
  tickets: z.number({ error: 'Group size must be a whole number' }).int('Group size must be a whole number').min(2, 'A group is at least 2 tickets').max(50, 'Use a group size of 50 or fewer'),
  totalPaise: whole('Group price'),
});

type Tier = { tickets: number; totalPaise: number };

/**
 * A group price is the total for that many tickets. It must save money: no more than buying the
 * same tickets one by one, and no more than the cheapest way to make them up from smaller groups
 * (otherwise customers would never pick it). Each size can be listed once.
 */
function checkTiers(tiers: Tier[], singlePrice: number, ctx: z.RefinementCtx, path: (string | number)[]): void {
  const seen = new Set<number>();
  tiers.forEach((tier, i) => {
    if (seen.has(tier.tickets)) {
      ctx.addIssue({ code: 'custom', path: [...path, 'groupPrices', i, 'tickets'], message: 'Each group size can only be listed once' });
      return;
    }
    seen.add(tier.tickets);
    if (tier.totalPaise > singlePrice * tier.tickets) {
      ctx.addIssue({ code: 'custom', path: [...path, 'groupPrices', i, 'totalPaise'], message: 'A group price cannot be more than buying those tickets one by one' });
      return;
    }
    const smaller = tiers.filter((other) => other.tickets < tier.tickets);
    if (tier.totalPaise > cheapestTotal(tier.tickets, singlePrice, smaller)) {
      ctx.addIssue({ code: 'custom', path: [...path, 'groupPrices', i, 'totalPaise'], message: 'These tickets cost less as smaller groups, so this group price would never be used' });
    }
  });
}

const groupPrices = z.array(groupPrice).max(MAX_GROUP_PRICES, `Use at most ${MAX_GROUP_PRICES} group prices`).default([]);

const newSection = z
  .object({ name: text('Section name', 60), seats: whole('Seats'), pricePaise: whole('Price'), groupPrices })
  .superRefine((s, ctx) => checkTiers(s.groupPrices, s.pricePaise, ctx, []));

const sectionPricing = z
  .object({ id: z.number().int().min(1), pricePaise: whole('Price'), groupPrices })
  .superRefine((s, ctx) => checkTiers(s.groupPrices, s.pricePaise, ctx, []));

/** Accepts a data address of a real PNG, JPEG or WebP under 300 KB. Returns the reason if not. */
export function checkImage(value: string): string | { type: string; data: Buffer } {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return 'Use a PNG, JPEG or WebP image';
  const type = match[1]!;
  const data = Buffer.from(match[2]!, 'base64');
  if (data.length > MAX_THUMBNAIL_BYTES) return 'Use an image under 300 KB';
  const isReal =
    (type === 'image/png' && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) ||
    (type === 'image/jpeg' && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) ||
    (type === 'image/webp' && data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP');
  return isReal ? { type, data } : 'That file is not a real image of the type it claims';
}

const thumbnail = z.string().superRefine((value, ctx) => {
  const result = checkImage(value);
  if (typeof result === 'string') ctx.addIssue({ code: 'custom', message: result });
});

const uniqueNames = (sections: { name: string }[], ctx: z.RefinementCtx) => {
  const names = sections.map((s) => s.name.toLowerCase());
  if (new Set(names).size !== names.length) ctx.addIssue({ code: 'custom', path: [], message: 'Each section needs a different name' });
};

const screen = z.number({ error: 'Choose screen 1, 2 or 3' }).int('Choose screen 1, 2 or 3').refine((n) => (SCREENS as readonly number[]).includes(n), 'Choose screen 1, 2 or 3');

const trailer = z
  .string({ error: 'Enter a YouTube address' })
  .transform((value, ctx) => {
    const id = youtubeId(value);
    if (!id) {
      ctx.addIssue({ code: 'custom', message: 'Enter a YouTube address, such as https://youtu.be/abc123XYZ_0' });
      return z.NEVER;
    }
    return watchUrl(id);
  });

export const createEventSchema = z
  .object({
    name: text('Name'),
    category: z.enum(CATEGORIES, { error: `Category must be one of: ${CATEGORIES.join(', ')}` }),
    startsAt: when,
    venue,
    sections: z.array(newSection).min(1, 'Add at least one ticket section').max(MAX_SECTIONS, `Use at most ${MAX_SECTIONS} sections`).superRefine(uniqueNames),
    thumbnail: thumbnail.optional(),
    screen: z.number().optional(),
    trailerUrl: trailer.optional(),
  })
  .superRefine((e, ctx) => {
    if (e.category !== 'movie') {
      if (e.screen !== undefined) ctx.addIssue({ code: 'custom', path: ['screen'], message: 'Only a movie has a screen' });
      if (e.trailerUrl !== undefined) ctx.addIssue({ code: 'custom', path: ['trailerUrl'], message: 'Only a movie has a trailer' });
      return;
    }
    // A movie runs on a screen with three layers of 50 seats: the shape is fixed so the seat map always fits.
    if (!screen.safeParse(e.screen).success) ctx.addIssue({ code: 'custom', path: ['screen'], message: 'Choose screen 1, 2 or 3' });
    if (e.sections.length !== LAYER_COUNT) ctx.addIssue({ code: 'custom', path: ['sections'], message: `A movie has exactly ${LAYER_COUNT} layers` });
    else if (e.sections.some((s) => s.seats !== SEATS_PER_LAYER)) ctx.addIssue({ code: 'custom', path: ['sections'], message: `Every layer has exactly ${SEATS_PER_LAYER} seats` });
  });

// Seats are not editable here: only add-seats and bookings change them. The code never changes.
export const changeEventSchema = z.object({
  name: text('Name').optional(),
  category: z.enum(CATEGORIES, { error: `Category must be one of: ${CATEGORIES.join(', ')}` }).optional(),
  startsAt: when.optional(),
  venue: venue.optional(),
  sections: z.array(sectionPricing).min(1).max(MAX_SECTIONS).optional(),
  thumbnail: thumbnail.nullable().optional(),
  screen: screen.optional(),
  trailerUrl: trailer.nullable().optional(),
});

export const addSeatsSchema = z.object({
  sectionId: z.number({ error: 'Choose a section' }).int('Choose a section').min(1, 'Choose a section'),
  seats: z.number({ error: 'Seats must be a whole number' }).int('Seats must be a whole number').min(1, 'Add at least 1 seat'),
});

export const searchSchema = z.object({
  name: z.string().trim().optional(),
  venue: z.string().trim().optional(),
  city: z.string().trim().optional(),
  state: z.string().trim().optional(),
  category: z.enum(CATEGORIES).optional(),
  from: when.optional(),
  to: when.optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
});

export const bookSchema = z
  .object({
    sectionId: z.number({ error: 'Choose a ticket section' }).int('Choose a ticket section').min(1, 'Choose a ticket section').optional(),
    tickets: z.number({ error: 'Tickets must be a whole number' }).int('Tickets must be a whole number').min(1, 'Book at least 1 ticket').optional(),
    // Movies only: the exact seats, such as ["A1", "F2"]. Without a sectionId they may come from several layers.
    seats: z.array(z.string().regex(SEAT_NAME, 'A seat is a row letter A-O and a number 1-10, such as B7')).max(SEATS_PER_LAYER * LAYER_COUNT).optional(),
  })
  .superRefine((b, ctx) => {
    if (b.sectionId === undefined) {
      if (!b.seats?.length) ctx.addIssue({ code: 'custom', path: ['sectionId'], message: 'Choose a ticket section' });
    } else if (b.tickets === undefined) {
      ctx.addIssue({ code: 'custom', path: ['tickets'], message: 'Tickets must be a whole number' });
    }
  });

export type NewEvent = z.infer<typeof createEventSchema>;
export type EventChanges = z.infer<typeof changeEventSchema>;
export type SearchFilters = z.infer<typeof searchSchema>;
