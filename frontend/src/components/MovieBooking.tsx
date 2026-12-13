import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { bookSeats, getSeatMap } from '../api/endpoints';
import type { Booking, EventItem, SeatMap } from '../api/types';
import { formatPaise, formatReference } from '../lib/format';
import { LAYER_COUNT, ROWS_PER_LAYER } from '../lib/hall';
import { cheapestTotal } from '../lib/pricing';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { SeatPicker } from './SeatPicker';

// three.js is large, so the 3D hall is only fetched when someone opens it.
const Hall3D = lazy(() => import('./Hall3D'));

const layerOf = (seat: string) => Math.floor((seat.charCodeAt(0) - 65) / ROWS_PER_LAYER);
const bySeat = (a: string, b: string) => a.charCodeAt(0) - b.charCodeAt(0) || Number(a.slice(1)) - Number(b.slice(1));

interface Props {
  event: EventItem;
  /** Called after a booking, so the page can show the new seat counts. */
  onBooked: () => void;
}

/**
 * Booking a movie: the whole hall is on screen and the customer picks seats from any layers, so one booking can
 * mix Standard, Prime and Recliner. Each layer is priced on its own (with its own group prices) and the prices add up.
 */
export function MovieBooking({ event, onBooked }: Props) {
  const [seatMap, setSeatMap] = useState<SeatMap | null>(null);
  const [seats, setSeats] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [booked, setBooked] = useState<Booking[] | null>(null);
  const [show3d, setShow3d] = useState(false);

  const started = new Date(event.startsAt).getTime() <= Date.now();
  const soldOut = event.seatsAvailable <= 0;

  useEffect(() => {
    getSeatMap(event.id)
      .then((r) => setSeatMap(r.seatMap))
      .catch((e: Error) => setMessage(e.message));
  }, [event.id]);

  const sectionOf = (layer: number) => event.sections.find((s) => s.id === seatMap?.layers[layer]?.sectionId);
  const chosenIn = (layer: number) => seats.filter((s) => layerOf(s) === layer).sort(bySeat);
  const lines = Array.from({ length: LAYER_COUNT }, (_, layer) => {
    const section = sectionOf(layer);
    const mine = chosenIn(layer);
    return { layer, section, mine, total: section && mine.length ? cheapestTotal(mine.length, section.pricePaise, section.groupPrices) : 0 };
  }).filter((l) => l.mine.length > 0);
  const total = lines.reduce((sum, l) => sum + l.total, 0);
  // A layer with a group price stops at its largest group size: for more, the customer books again.
  const atLimit = lines.filter((l) => l.section?.maxPerBooking != null && l.mine.length >= l.section.maxPerBooking);

  const toggleSeat = (seat: string) => setSeats((list) => (list.includes(seat) ? list.filter((s) => s !== seat) : [...list, seat]));
  const isBlocked = (seat: string) => {
    const section = sectionOf(layerOf(seat));
    return section?.maxPerBooking != null && chosenIn(layerOf(seat)).length >= section.maxPerBooking;
  };

  async function book() {
    setBusy(true);
    setMessage('');
    setBooked(null);
    try {
      const { bookings } = await bookSeats(event.id, seats);
      setBooked(bookings);
      setSeats([]);
      onBooked();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      // Whatever happened, the map may have changed (someone else booked), so draw it again and drop seats now taken.
      getSeatMap(event.id)
        .then((r) => {
          setSeatMap(r.seatMap);
          setSeats((list) => list.filter((s) => !r.seatMap.taken.includes(s)));
        })
        .catch(() => undefined);
      setBusy(false);
    }
  }

  const layers = (seatMap?.layers ?? []).map((l) => {
    const section = event.sections.find((s) => s.id === l.sectionId);
    const groups = [...(section?.groupPrices ?? [])].sort((a, b) => a.tickets - b.tickets).map((g) => `${g.tickets} for ${formatPaise(g.totalPaise)}`);
    return { ...l, note: section ? [formatPaise(section.pricePaise), ...groups].join(' · ') : undefined };
  });
  const label = soldOut ? 'Sold out' : started ? 'Event has started' : seats.length ? `Book ${seats.length} ticket${seats.length === 1 ? '' : 's'} · ${formatPaise(total)}` : 'Book tickets';

  return (
    <>
      <div className="mt-6 rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
        {!soldOut && !started && (
          <Button variant="secondary" className="mb-4 w-full" onClick={() => setShow3d(true)} disabled={!seatMap}>
            3D view
          </Button>
        )}
        {seatMap && !soldOut && !started && (
          <div className="space-y-3">
            <p className="text-[15px] font-medium">Screen {seatMap.screen}</p>
            <SeatPicker layers={layers} taken={seatMap.taken} selected={seats} isBlocked={isBlocked} onToggle={toggleSeat} />
          </div>
        )}
        {lines.length > 0 && (
          <ul aria-label="Your seats" className="mt-4 space-y-1 text-sm">
            {lines.map((l) => (
              <li key={l.layer} className="flex justify-between gap-3">
                <span>
                  {l.section?.name}: {l.mine.join(', ')}
                </span>
                <span className="tabular-nums">{formatPaise(l.total)}</span>
              </li>
            ))}
          </ul>
        )}
        {seats.length === 0 && !soldOut && !started && <p className="mt-4 text-sm text-ink-2">Choose at least one seat. You can mix layers in one booking.</p>}
        {atLimit.map((l) => (
          <p key={l.layer} className="mt-2 text-sm text-ink-2">
            You can book up to {l.section!.maxPerBooking} tickets of {l.section!.name} at a time. For more, make a second booking.
          </p>
        ))}
        <Button onClick={() => void book()} disabled={soldOut || started || seats.length === 0} busy={busy} busyLabel="Booking…" className="mt-5 w-full">
          {label}
        </Button>
        {message && (
          <p role="alert" className="mt-4 rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
            {message}
          </p>
        )}
      </div>

      {booked && (
        <div role="status" className="mt-4 rounded-2xl bg-pine-tint p-5">
          <p className="flex items-center gap-2 text-lg font-semibold">
            <Icon name="check" className="text-pine" />
            You're booked.
          </p>
          <ul className="mt-1 space-y-1">
            {booked.map((b) => (
              <li key={b.id}>
                <span className="font-print font-semibold">{formatReference(b.id)}</span>, {b.section.name}, seats {b.seats.join(', ')}, {formatPaise(b.totalPaise)}
              </li>
            ))}
          </ul>
          <p className="mt-2 font-semibold">Total {formatPaise(booked.reduce((sum, b) => sum + b.totalPaise, 0))}</p>
          <Link to="/bookings" className="btn-line mt-3">
            View my bookings
          </Link>
        </div>
      )}

      {show3d && seatMap && (
        <Suspense fallback={null}>
          <Hall3D layers={seatMap.layers} taken={seatMap.taken} selected={seats} onToggle={toggleSeat} trailerUrl={event.trailerUrl} onClose={() => setShow3d(false)} title={`${event.name}, screen ${seatMap.screen}`} />
        </Suspense>
      )}
    </>
  );
}
