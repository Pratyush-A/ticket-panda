import { describe, expect, it } from 'vitest';
import { SEATS_PER_LAYER, layerRows, seatsOfLayer } from './hall';

describe('the movie hall layout (the same as the server: 3 layers of 5 rows of 10)', () => {
  it('gives 50 seats to each layer', () => {
    expect(SEATS_PER_LAYER).toBe(50);
    for (const layer of [0, 1, 2]) expect(seatsOfLayer(layer)).toHaveLength(50);
  });

  it('names rows A to E, F to J and K to O', () => {
    expect(layerRows(0).map((r) => r.letter)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(layerRows(1).map((r) => r.letter)).toEqual(['F', 'G', 'H', 'I', 'J']);
    expect(layerRows(2).map((r) => r.letter)).toEqual(['K', 'L', 'M', 'N', 'O']);
  });

  it('lists seats row by row, 1 to 10', () => {
    expect(seatsOfLayer(1).slice(0, 3)).toEqual(['F1', 'F2', 'F3']);
    expect(seatsOfLayer(1)[49]).toBe('J10');
  });
});
