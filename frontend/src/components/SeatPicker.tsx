import { layerRows } from '../lib/hall';

interface Props {
  layers: { sectionId: number; name: string }[];
  /** The layer being booked. */
  sectionId: number;
  taken: string[];
  selected: string[];
  /** How many seats the customer can still hold: the number of tickets. */
  max: number;
  onToggle: (seat: string) => void;
}

/** The seats of one layer as a grid, the screen at the top. Taken seats cannot be chosen. */
export function SeatPicker({ layers, sectionId, taken, selected, max, onToggle }: Props) {
  const layer = Math.max(0, layers.findIndex((l) => l.sectionId === sectionId));
  const full = selected.length >= max;
  return (
    <div className="space-y-3">
      <p className="text-center text-xs font-medium uppercase tracking-wide text-muted">Screen this way</p>
      <div className="mx-auto h-1.5 w-4/5 rounded-sm bg-ink/70" aria-hidden="true" />
      <div className="space-y-1.5 overflow-x-auto pb-1">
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
                  disabled={isTaken || (!isChosen && full)}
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
      </div>
      <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-ink-2">
        <span>White: free</span>
        <span>Green: yours</span>
        <span>Grey: taken</span>
      </p>
    </div>
  );
}
