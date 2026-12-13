import { layerRows, LAYER_COUNT } from '../lib/hall';

interface Props {
  /** The three layers, front to back, each with a short note such as its price. */
  layers: { sectionId: number; name: string; note?: string }[];
  taken: string[];
  selected: string[];
  /** Seats the page does not allow right now, such as a layer that is at its limit. A chosen seat is never blocked. */
  isBlocked?: (seat: string) => boolean;
  onToggle: (seat: string) => void;
}

/** The whole hall as a grid, the screen at the top and the three layers front to back. Taken seats cannot be chosen. */
export function SeatPicker({ layers, taken, selected, isBlocked, onToggle }: Props) {
  return (
    <div className="space-y-3">
      <p className="text-center text-xs font-medium uppercase tracking-wide text-muted">Screen this way</p>
      <div className="mx-auto h-1.5 w-4/5 rounded-sm bg-ink/70" aria-hidden="true" />
      <div className="space-y-4 overflow-x-auto pb-1">
        {Array.from({ length: LAYER_COUNT }, (_, layer) => (
          <section key={layer} className="space-y-1.5">
            <h3 className="text-center text-sm font-semibold">
              {layers[layer]?.name ?? `Layer ${layer + 1}`}
              {layers[layer]?.note ? <span className="font-normal text-ink-2">{` · ${layers[layer]!.note}`}</span> : null}
            </h3>
            {layerRows(layer).map((row) => (
              <div key={row.letter} className="flex items-center justify-center gap-1">
                <span className="w-4 text-center text-xs text-muted" aria-hidden="true">{row.letter}</span>
                {row.seats.map((seat, i) => {
                  const isTaken = taken.includes(seat);
                  const isChosen = selected.includes(seat);
                  return (
                    <button
                      key={seat}
                      type="button"
                      aria-label={isTaken ? `Seat ${seat}, taken` : `Seat ${seat}`}
                      aria-pressed={isChosen}
                      disabled={isTaken || (!isChosen && Boolean(isBlocked?.(seat)))}
                      onClick={() => onToggle(seat)}
                      className={`h-7 w-7 shrink-0 rounded-md text-[10px] font-medium tabular-nums ring-1 sm:h-8 sm:w-8 sm:text-xs ${i === 4 ? 'mr-3' : ''} ${
                        isTaken ? 'cursor-not-allowed bg-raised text-muted/60 ring-line' : isChosen ? 'bg-pine text-card ring-pine' : 'bg-card ring-line hover:bg-raised disabled:opacity-40'
                      }`}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
            ))}
          </section>
        ))}
      </div>
      <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-ink-2">
        <span>White: free</span>
        <span>Green: yours</span>
        <span>Grey: taken</span>
      </p>
    </div>
  );
}
