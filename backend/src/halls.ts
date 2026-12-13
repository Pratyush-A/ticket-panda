/**
 * Every movie screen has the same shape: three layers of 50 seats, each layer being 5 rows of 10.
 * Seats are named by row letter and number, so the layers are A1-E10, F1-J10 and K1-O10.
 */
export const SCREENS = [1, 2, 3] as const;
export const LAYER_COUNT = 3;
export const ROWS_PER_LAYER = 5;
export const SEATS_PER_ROW = 10;
export const SEATS_PER_LAYER = ROWS_PER_LAYER * SEATS_PER_ROW;
export const SEAT_NAME = /^[A-O](?:[1-9]|10)$/;

const ROW_LETTERS = 'ABCDEFGHIJKLMNO';

/** The layer (0, 1 or 2) a seat belongs to, or null when the name is not a seat on a screen. */
export function layerOfSeat(seat: string): number | null {
  if (!SEAT_NAME.test(seat)) return null;
  return Math.floor(ROW_LETTERS.indexOf(seat[0]!) / ROWS_PER_LAYER);
}

/** All 50 seat names of a layer. */
export function seatsOfLayer(layer: number): string[] {
  const out: string[] = [];
  for (let r = 0; r < ROWS_PER_LAYER; r++) for (let n = 1; n <= SEATS_PER_ROW; n++) out.push(`${ROW_LETTERS[layer * ROWS_PER_LAYER + r]}${n}`);
  return out;
}
