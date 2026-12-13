import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { bookTickets, searchEvents } from '../api/endpoints';
import type { Booking, EventItem } from '../api/types';
import { TicketStepper } from '../components/TicketStepper';
import { categoryLabel, formatPaise, formatReference, formatStart, seatsLabel } from '../lib/format';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/Icon';
import { Poster } from '../ui/Poster';

export default function EventPage() {
  const id = Number(useParams().id);
  const [event, setEvent] = useState<EventItem | null | undefined>(undefined); // undefined = loading, null = not found
  const [loadError, setLoadError] = useState('');
  const [tickets, setTickets] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [booked, setBooked] = useState<Booking | null>(null);

  // The API lists upcoming events; there is no single-event endpoint, so find this one in the list.
  useEffect(() => {
    searchEvents({})
      .then((r) => setEvent(r.events.find((e) => e.id === id) ?? null))
      .catch((e: Error) => setLoadError(e.message));
  }, [id]);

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
  const count = Math.min(Math.max(tickets, 1), Math.max(event.seatsAvailable, 1));
  const total = formatPaise(event.pricePaise * count);

  async function book() {
    if (!event) return;
    setBusy(true);
    setMessage('');
    setBooked(null);
    try {
      const { booking } = await bookTickets(event.id, count);
      setBooked(booking);
      setEvent({ ...event, seatsAvailable: event.seatsAvailable - booking.tickets });
      setTickets(1);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const bookLabel = soldOut ? 'Sold out' : started ? 'Event has started' : `Book ${count} ticket${count === 1 ? '' : 's'} · ${total}`;

  return (
    <article className="grid gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-10">
      <div className="md:sticky md:top-24 md:self-start">
        <Poster event={event} aspect="aspect-[4/3] md:aspect-[4/5]" className="rounded-2xl ring-1 ring-line" />
      </div>

      <div>
        <h1 className="text-3xl font-semibold leading-tight tracking-[-0.01em] sm:text-4xl">{event.name}</h1>
        <p className="mt-1 text-lg text-ink-2">
          <span>{categoryLabel(event.category)}</span>
        </p>

        <dl className="mt-5 divide-y divide-line border-y border-line">
          <div className="flex items-start gap-3 py-3">
            <Icon name="calendar" className="mt-0.5 shrink-0 text-sky" />
            <dt className="sr-only">Starts</dt>
            <dd>{formatStart(event.startsAt)}</dd>
          </div>
          <div className="flex items-start gap-3 py-3">
            <Icon name="pin" className="mt-0.5 shrink-0 text-sky" />
            <dt className="sr-only">Venue</dt>
            <dd>{event.venue}</dd>
          </div>
          <div className="flex items-start gap-3 py-3">
            <Icon name="ticket" className="mt-0.5 shrink-0 text-sky" />
            <dt className="sr-only">Price</dt>
            <dd>{formatPaise(event.pricePaise)} per ticket</dd>
          </div>
          <div className="flex items-start gap-3 py-3">
            <Icon name="user" className="mt-0.5 shrink-0 text-sky" />
            <dt className="sr-only">Availability</dt>
            <dd className={event.seatsAvailable <= 10 ? 'font-medium text-danger' : undefined}>{seatsLabel(event.seatsAvailable)}</dd>
          </div>
        </dl>

        <div className="mt-6 rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
          <div className="flex items-baseline justify-between gap-4">
            <p className="text-2xl font-semibold tabular-nums">
              {formatPaise(event.pricePaise)} <span className="text-base font-normal text-ink-2">per ticket</span>
            </p>
          </div>
          {!soldOut && !started && (
            <div className="mt-5 flex items-center justify-between gap-4">
              <p className="text-[15px] font-medium">Tickets</p>
              <TicketStepper value={count} max={event.seatsAvailable} onChange={setTickets} />
            </div>
          )}
          <Button onClick={() => void book()} disabled={soldOut || started} busy={busy} busyLabel="Booking…" className="mt-5 w-full">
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
              Reference <span className="font-print font-semibold">{formatReference(booked.id)}</span>, {booked.tickets} ticket{booked.tickets === 1 ? '' : 's'}, {formatPaise(booked.totalPaise)}
            </p>
            <Link to="/bookings" className="btn-line mt-3">
              View my bookings
            </Link>
          </div>
        )}
      </div>
    </article>
  );
}
