import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { bookTickets, getSeatMap, searchEvents, thumbnailSrc } from '../api/endpoints';
import type { Booking, EventItem, SeatMap, Section } from '../api/types';
import { SeatPicker } from '../components/SeatPicker';
import { embedUrl, watchPage, youtubeId } from '../lib/youtube';
import { ROWS_PER_LAYER } from '../lib/hall';
import { Dialog } from '../ui/Dialog';
import { TicketStepper } from '../components/TicketStepper';
import { categoryLabel, formatPaise, formatReference, formatStart, seatsLabel } from '../lib/format';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/Icon';
import { cheapestTotal } from '../lib/pricing';
import { Poster } from '../ui/Poster';

// three.js is large, so the 3D hall is only fetched when someone opens it.
const Hall3D = lazy(() => import('../components/Hall3D'));

export default function EventPage() {
  const id = Number(useParams().id);
  const [event, setEvent] = useState<EventItem | null | undefined>(undefined); // undefined = loading, null = not found
  const [loadError, setLoadError] = useState('');
  const [tickets, setTickets] = useState(1);
  const [chosen, setChosen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [booked, setBooked] = useState<Booking | null>(null);
  const [seatMap, setSeatMap] = useState<SeatMap | null>(null);
  const [seats, setSeats] = useState<string[]>([]);
  const [show3d, setShow3d] = useState(false);
  const [showTrailer, setShowTrailer] = useState(false);

  // The API lists upcoming events; there is no single-event endpoint, so find this one in the list.
  useEffect(() => {
    searchEvents({})
      .then((r) => setEvent(r.events.find((e) => e.id === id) ?? null))
      .catch((e: Error) => setLoadError(e.message));
  }, [id]);

  const isMovie = event?.category === 'movie';
  useEffect(() => {
    if (!isMovie) return;
    getSeatMap(id)
      .then((r) => setSeatMap(r.seatMap))
      .catch((e: Error) => setMessage(e.message));
  }, [id, isMovie]);

  if (loadError) return <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-danger">{loadError}</p>;
  if (event === undefined) return <div className="h-96 animate-pulse rounded-2xl bg-raised" aria-busy="true" aria-label="Loading event" />;
  if (event === null) {
    return (
      <EmptyState heading title="Event not found" mood="think">
        <p>It may have started already, or the address is wrong.</p>
        <Link to="/" className="btn-line mt-4">
          See all events
        </Link>
      </EmptyState>
    );
  }

  const started = new Date(event.startsAt).getTime() <= Date.now();
  const soldOut = event.seatsAvailable <= 0;
  // Until the person picks, start on the first section that still has seats.
  const section: Section | undefined = event.sections.find((x) => x.id === chosen) ?? event.sections.find((x) => x.seatsAvailable > 0) ?? event.sections[0];
  // At most the seats left, and at most the largest group size: for more tickets the customer books again.
  const limit = section ? Math.max(1, Math.min(section.seatsAvailable, section.maxPerBooking ?? section.seatsAvailable)) : 1;
  const count = Math.min(Math.max(tickets, 1), limit);
  const capped = section?.maxPerBooking != null && section.maxPerBooking <= section.seatsAvailable;
  const totalPaise = section ? cheapestTotal(count, section.pricePaise, section.groupPrices) : 0;
  const saving = section ? section.pricePaise * count - totalPaise : 0;
  const total = formatPaise(totalPaise);
  const { venue } = event;
  const trailerId = isMovie && event.trailerUrl ? youtubeId(event.trailerUrl) : null;
  // A movie is booked seat by seat: one seat for each ticket.
  const needSeats = isMovie && !soldOut && !started;
  const seatsReady = !needSeats || seats.length === count;

  function toggleSeat(seat: string) {
    setSeats((list) => (list.includes(seat) ? list.filter((s) => s !== seat) : list.length < count ? [...list, seat] : list));
  }
  /**
   * A seat picked in the 3D hall. A booking is one layer, so a seat in another layer moves the booking to that layer
   * and starts the choice again from this seat. With one ticket, picking another seat swaps it.
   */
  function pickSeat(seat: string) {
    const layer = Math.floor((seat.charCodeAt(0) - 65) / ROWS_PER_LAYER);
    const target = seatMap?.layers[layer];
    if (!target) return;
    if (target.sectionId !== section?.id) {
      const wanted = event?.sections.find((x) => x.id === target.sectionId);
      if (!wanted || wanted.seatsAvailable <= 0) return;
      setChosen(target.sectionId);
      setSeats([seat]);
      return;
    }
    if (seats.includes(seat) || seats.length < count) return toggleSeat(seat);
    if (count === 1) setSeats([seat]);
  }
  function changeTickets(n: number) {
    setTickets(n);
    setSeats((list) => list.slice(0, n));
  }

  async function book() {
    if (!event || !section) return;
    setBusy(true);
    setMessage('');
    setBooked(null);
    try {
      const { booking } = await bookTickets(event.id, section.id, count, isMovie ? seats : undefined);
      setBooked(booking);
      setEvent({
        ...event,
        seatsAvailable: event.seatsAvailable - booking.tickets,
        sections: event.sections.map((x) => (x.id === section.id ? { ...x, seatsAvailable: x.seatsAvailable - booking.tickets } : x)),
      });
      setTickets(1);
      setSeats([]);
      if (isMovie) getSeatMap(event.id).then((r) => setSeatMap(r.seatMap)).catch(() => undefined);
    } catch (e) {
      setMessage((e as Error).message);
      if (isMovie) getSeatMap(event.id).then((r) => { setSeatMap(r.seatMap); setSeats((list) => list.filter((s) => !r.seatMap.taken.includes(s))); }).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  const bookLabel = soldOut ? 'Sold out' : started ? 'Event has started' : `Book ${count} ticket${count === 1 ? '' : 's'} · ${total}`;

  return (
    <article className="grid gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-10">
      <div className="md:sticky md:top-24 md:self-start">
        <Poster event={{ ...event, imageUrl: thumbnailSrc(event) }} aspect="aspect-[4/3] md:aspect-[4/5]" className="rounded-2xl ring-1 ring-line" />
      </div>

      <div>
        <h1 className="text-3xl font-semibold leading-tight tracking-[-0.01em] sm:text-4xl">{event.name}</h1>
        <p className="mt-1 text-lg text-ink-2">
          <span>{categoryLabel(event.category)}</span>
          {event.screen != null && <span> · </span>}
          {event.screen != null && <span>Screen {event.screen}</span>}
        </p>

        {trailerId && (
          <Button variant="secondary" className="mt-4" onClick={() => setShowTrailer(true)}>
            Watch trailer
          </Button>
        )}

        <dl className="mt-5 divide-y divide-line border-y border-line">
          <div className="flex items-start gap-3 py-3">
            <Icon name="calendar" className="mt-0.5 shrink-0 text-sky" />
            <dt className="sr-only">Starts</dt>
            <dd>{formatStart(event.startsAt)}</dd>
          </div>
          <div className="flex items-start gap-3 py-3">
            <Icon name="pin" className="mt-0.5 shrink-0 text-sky" />
            <dt className="sr-only">Venue</dt>
            <dd>
              <span className="font-medium">{venue.name}</span>
              {[venue.addressLine1, venue.addressLine2, venue.addressLine3].filter(Boolean).map((line) => (
                <span key={line} className="block text-ink-2">
                  {line}
                </span>
              ))}
              <span className="block text-ink-2">
                {venue.city}, {venue.state} {venue.pincode}
              </span>
            </dd>
          </div>
          <div className="flex items-start gap-3 py-3">
            <Icon name="ticket" className="mt-0.5 shrink-0 text-sky" />
            <dt className="sr-only">Price</dt>
            <dd>
              From {formatPaise(event.fromPaise)} per ticket
            </dd>
          </div>
          <div className="flex items-start gap-3 py-3">
            <Icon name="user" className="mt-0.5 shrink-0 text-sky" />
            <dt className="sr-only">Availability</dt>
            <dd className={event.seatsAvailable <= 10 ? 'font-medium text-danger' : undefined}>{seatsLabel(event.seatsAvailable)}</dd>
          </div>
        </dl>

        <div className="mt-6 rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
          {isMovie && !soldOut && !started && (
            <Button variant="secondary" className="mb-4 w-full" onClick={() => setShow3d(true)} disabled={!seatMap}>
              3D view
            </Button>
          )}
          <fieldset className="min-w-0">
            <legend className="sr-only">Ticket section</legend>
            <div role="radiogroup" aria-label="Ticket section" className="space-y-2">
              {event.sections.map((x) => {
                const full = x.seatsAvailable <= 0;
                return (
                  <label key={x.id} className={`block rounded-xl p-4 ring-1 ${section?.id === x.id ? 'bg-raised ring-2 ring-ink' : 'ring-line'} ${full ? 'opacity-60' : 'cursor-pointer'}`}>
                    <span className="flex items-start gap-3">
                      <input type="radio" name="section" className="mt-1.5" checked={section?.id === x.id} disabled={full || started} onChange={() => { setChosen(x.id); setTickets(1); setSeats([]); }} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="font-semibold">{x.name}</span>
                          <span className="font-semibold tabular-nums">{formatPaise(x.pricePaise)}</span>
                        </span>
                        {[...x.groupPrices].sort((a, b) => a.tickets - b.tickets).map((g) => (
                          <span key={g.tickets} className="block text-sm text-ink-2">
                            {g.tickets} tickets: {formatPaise(g.totalPaise)}
                          </span>
                        ))}
                        <span className={`block text-sm ${x.seatsAvailable <= 10 ? 'font-medium text-danger' : 'text-muted'}`}>{seatsLabel(x.seatsAvailable)}</span>
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          {!soldOut && !started && (
            <div className="mt-5 flex items-center justify-between gap-4">
              <p className="text-[15px] font-medium">Tickets</p>
              <TicketStepper value={count} max={limit} onChange={changeTickets} />
            </div>
          )}
          {capped && !soldOut && !started && section && (
            <p className="mt-3 text-sm text-ink-2">You can book up to {section.maxPerBooking} tickets at a time. For more tickets, make a second booking.</p>
          )}
          {saving > 0 && !soldOut && !started && (
            <p className="mt-3 text-sm text-pine">
              Group price applied, you save {formatPaise(saving)}.
            </p>
          )}
          {needSeats && section && seatMap && (
            <div className="mt-5 border-t border-line pt-5">
              <p className="mb-3 text-[15px] font-medium">Screen {seatMap.screen}, {section.name}</p>
              <SeatPicker layers={seatMap.layers} sectionId={section.id} taken={seatMap.taken} selected={seats} max={count} onToggle={toggleSeat} />
              <p className="mt-3 text-sm text-ink-2">
                {seats.length === count ? `Seats ${seats.join(', ')}` : `Choose ${count} seat${count === 1 ? '' : 's'} (${seats.length} chosen)`}
              </p>
            </div>
          )}
          <Button onClick={() => void book()} disabled={soldOut || started || !seatsReady} busy={busy} busyLabel="Booking…" className="mt-5 w-full">
            {bookLabel}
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
            <p className="mt-1">
              Reference <span className="font-print font-semibold">{formatReference(booked.id)}</span>, {booked.section.name}, {booked.tickets} ticket{booked.tickets === 1 ? '' : 's'}{booked.seats?.length ? `, seats ${booked.seats.join(', ')}` : ''}, {formatPaise(booked.totalPaise)}
            </p>
            <Link to="/bookings" className="btn-line mt-3">
              View my bookings
            </Link>
          </div>
        )}
      </div>
      {showTrailer && trailerId && (
        <Dialog title={`${event.name}: trailer`} onClose={() => setShowTrailer(false)} wide>
          <div className="aspect-video overflow-hidden rounded-xl bg-raised ring-1 ring-line">
            <iframe src={embedUrl(trailerId, { autoplay: true })} title={`${event.name} trailer`} className="h-full w-full" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          </div>
          <p className="mt-3 text-sm text-ink-2">
            Video not playing? <a className="underline" href={watchPage(trailerId)} target="_blank" rel="noreferrer">Watch it on YouTube</a>.
          </p>
        </Dialog>
      )}
      {show3d && seatMap && section && (
        <Suspense fallback={null}>
          <Hall3D layers={seatMap.layers} taken={seatMap.taken} selected={seats} max={count} onToggle={pickSeat} trailerUrl={event.trailerUrl} onClose={() => setShow3d(false)} title={`${event.name}, screen ${seatMap.screen}`} />
        </Suspense>
      )}
    </article>
  );
}
