/** The movie hall layout. It is the same on the server (backend/src/halls.ts): 3 layers, each 5 rows of 10 seats. */
export const LAYER_COUNT = 3;
export const ROWS_PER_LAYER = 5;
export const SEATS_PER_ROW = 10;
export const SEATS_PER_LAYER = ROWS_PER_LAYER * SEATS_PER_ROW;

export interface SeatRow {
  letter: string;
  seats: string[];
}

/** The rows of one layer, front to back: layer 0 is A to E, layer 1 is F to J, layer 2 is K to O. */
export function layerRows(layer: number): SeatRow[] {
  return Array.from({ length: ROWS_PER_LAYER }, (_, r) => {
    const letter = String.fromCharCode(65 + layer * ROWS_PER_LAYER + r);
    return { letter, seats: Array.from({ length: SEATS_PER_ROW }, (_, n) => `${letter}${n + 1}`) };
  });
}

export const seatsOfLayer = (layer: number): string[] => layerRows(layer).flatMap((row) => row.seats);
