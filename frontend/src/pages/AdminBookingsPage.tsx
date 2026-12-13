import { useEffect, useMemo, useState } from 'react';
import { adminBookings } from '../api/endpoints';
import type { AdminBooking } from '../api/types';
import { formatPaise, formatReference, formatStart } from '../lib/format';
import { EmptyState } from '../ui/EmptyState';
import { Select } from '../ui/Select';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The admin's view of who booked what, across every customer. Cancelled bookings are shown but not counted. */
export default function AdminBookingsPage() {
  const [bookings, setBookings] = useState<AdminBooking[] | null>(null);
  const [error, setError] = useState('');
  const [eventId, setEventId] = useState('');

  useEffect(() => {
    adminBookings()
      .then((r) => setBookings(r.bookings))
      .catch((e: Error) => setError(e.message));
  }, []);

  const events = useMemo(() => {
    const seen = new Map<number, string>();
    for (const b of bookings ?? []) seen.set(b.event.id, b.event.name);
    return [...seen].map(([id, name]) => ({ value: String(id), label: name }));
  }, [bookings]);

  const shown = (bookings ?? []).filter((b) => eventId === '' || String(b.event.id) === eventId);
  const confirmed = shown.filter((b) => b.status === 'confirmed');
  const tickets = confirmed.reduce((sum, b) => sum + b.tickets, 0);
  const total = confirmed.reduce((sum, b) => sum + b.totalPaise, 0);

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-[-0.01em]">Bookings for your events</h1>

      <div className="mt-5">
        {error && (
          <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-danger">
            {error}
          </p>
        )}
        {!error && bookings === null && <div className="h-40 animate-pulse rounded-2xl bg-raised" aria-busy="true" aria-label="Loading bookings" />}
        {bookings?.length === 0 && <EmptyState title="No bookings yet." />}

        {bookings && bookings.length > 0 && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="w-full sm:w-72">
                <Select label="Event" value={eventId} onChange={(e) => setEventId(e.target.value)} options={[{ value: '', label: 'All events' }, ...events]} />
              </div>
              <p className="text-ink-2">{`${plural(confirmed.length, 'booking')}, ${plural(tickets, 'ticket')}, ${formatPaise(total)}`}</p>
            </div>

            <ul className="mt-5 divide-y divide-line overflow-hidden rounded-2xl bg-card ring-1 ring-line">
              {shown.map((b) => {
                const cancelled = b.status === 'cancelled';
                return (
                  <li key={b.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
                    <div>
                      <p className="font-print text-sm tracking-wide text-muted">
                        <span>{formatReference(b.id)}</span> · <span>{b.event.code}</span>
                      </p>
                      <h2 className={`text-lg font-semibold ${cancelled ? 'text-muted line-through' : ''}`}>{b.event.name}</h2>
                      <p className="text-ink-2">
                        {b.event.venue}, {b.event.city} · {formatStart(b.event.startsAt)}
                      </p>
                      <p className="text-ink-2">
                        {b.section.name}, {plural(b.tickets, 'ticket')}{b.seats.length > 0 && `, seats ${b.seats.join(', ')}`}
                      </p>
                    </div>
                    <div className="sm:text-right">
                      <p className="font-semibold tabular-nums">{formatPaise(b.totalPaise)}</p>
                      <p className={cancelled ? 'text-danger' : 'text-pine'}>{cancelled ? 'Cancelled' : 'Confirmed'}</p>
                      <p className="text-ink-2">{b.customer.phone ? `+${b.customer.phone}` : 'No phone number'}</p>
                      <p className="text-sm text-muted">Booked {formatStart(b.bookedAt)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </>
  );
}
