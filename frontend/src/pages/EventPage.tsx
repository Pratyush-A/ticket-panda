import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { bookTickets, searchEvents } from '../api/endpoints';
import type { Booking, EventItem } from '../api/types';
import { TicketStepper } from '../components/TicketStepper';
import { categoryLabel, formatPaise, formatReference, formatStart, seatsLabel } from '../lib/format';
import { Button } from '../ui/Button';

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

  if (loadError) return <p role="alert" className="font-semibold text-danger">{loadError}</p>;
  if (event === undefined) return <p className="text-muted">Loading…</p>;
  if (event === null) {
    return (
      <>
        <h1 className="mb-2 text-3xl font-bold">Event not found</h1>
        <p className="mb-4 text-muted">It may have started already, or the address is wrong.</p>
        <Link to="/" className="inline-flex min-h-11 items-center font-semibold text-pine underline">
          See all events
        </Link>
      </>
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
    <>
      <h1 className="mb-1 text-3xl font-bold">{event.name}</h1>
      <p className="mb-6 text-lg text-muted">
        <span className="font-semibold text-ink">{categoryLabel(event.category)}</span> · {event.venue}
      </p>

      <dl className="mb-6 grid max-w-md grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-y border-line py-4">
        <dt className="text-muted">Starts</dt>
        <dd className="font-semibold">{formatStart(event.startsAt)}</dd>
        <dt className="text-muted">Price</dt>
        <dd className="font-semibold">{formatPaise(event.pricePaise)} per ticket</dd>
        <dt className="text-muted">Availability</dt>
        <dd className="font-semibold">{seatsLabel(event.seatsAvailable)}</dd>
      </dl>

      {!soldOut && !started && (
        <div className="mb-4">
          <p className="mb-2 text-sm font-semibold">Tickets</p>
          <TicketStepper value={count} max={event.seatsAvailable} onChange={setTickets} />
        </div>
      )}

      <Button onClick={() => void book()} disabled={soldOut || started} busy={busy} busyLabel="Booking…" className="w-full sm:w-auto">
        {bookLabel}
      </Button>

      {message && (
        <p role="alert" className="mt-4 font-semibold text-danger">
          {message}
        </p>
      )}
      {booked && (
        <div role="status" className="mt-6 border-l-4 border-pine bg-wash p-4">
          <p className="text-lg font-bold">You're booked.</p>
          <p>
            Reference <span className="font-bold">{formatReference(booked.id)}</span> · {booked.tickets} ticket{booked.tickets === 1 ? '' : 's'} · {formatPaise(booked.totalPaise)}
          </p>
          <Link to="/bookings" className="inline-flex min-h-11 items-center font-semibold text-pine underline">
            View my bookings
          </Link>
        </div>
      )}
    </>
  );
}
