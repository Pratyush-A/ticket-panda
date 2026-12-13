import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { cancelBooking, myBookings } from '../api/endpoints';
import type { BookingWithEvent } from '../api/types';
import { formatPaise, formatReference, formatStart } from '../lib/format';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState } from '../ui/EmptyState';

export default function BookingsPage() {
  const [bookings, setBookings] = useState<BookingWithEvent[] | null>(null);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState<BookingWithEvent | null>(null);

  useEffect(() => {
    myBookings()
      .then((r) => setBookings(r.bookings))
      .catch((e: Error) => setError(e.message));
  }, []);

  async function confirmCancel() {
    if (!cancelling) return;
    await cancelBooking(cancelling.id);
    const done = cancelling.id;
    setBookings((list) => list?.map((b) => (b.id === done ? { ...b, status: 'cancelled', canCancel: false, cancelledAt: new Date().toISOString() } : b)) ?? null);
    setCancelling(null);
  }

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-[-0.01em]">My bookings</h1>
      <div className="mt-5">
        {error && <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-danger">{error}</p>}
        {!error && bookings === null && <div className="h-40 animate-pulse rounded-2xl bg-raised" aria-busy="true" aria-label="Loading your bookings" />}

        {bookings?.length === 0 && (
          <EmptyState title="No bookings yet.">
            <Link to="/" className="btn-primary mt-3">
              Browse events
            </Link>
          </EmptyState>
        )}

        {bookings && bookings.length > 0 && (
          <ul className="grid gap-5 md:grid-cols-2">
            {bookings.map((b) => {
              const cancelled = b.status === 'cancelled';
              return (
                // A ticket you own gets the stub: tear-off notches, a printed reference, a rubber stamp.
                <li key={b.id} className="overflow-hidden rounded-2xl bg-card ring-1 ring-line">
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className={`text-lg font-semibold leading-snug ${cancelled ? 'text-muted line-through' : ''}`}>{b.event.name}</h2>
                      <span className={`stamp -rotate-2 text-xs ${cancelled ? 'text-danger' : 'text-pine'}`}>{cancelled ? 'Cancelled' : 'Confirmed'}</span>
                    </div>
                    <p className="mt-1 text-ink-2">{b.event.venue}, {b.event.city}</p>
                    <p className="text-ink-2">{b.section.name}{b.seats.length > 0 && `, seats ${b.seats.join(', ')}`}</p>
                    <p className="text-ink-2">{formatStart(b.event.startsAt)}</p>
                  </div>
                  <div className="ticket-notch h-0 border-t border-dashed border-edge [--notch-at:0px]" aria-hidden="true" />
                  <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                    <div>
                      <p className="font-print text-sm tracking-wide text-ink-2">{formatReference(b.id)}</p>
                      <p className="mt-1 text-muted">{b.tickets} ticket{b.tickets === 1 ? '' : 's'}</p>
                      <p className="font-semibold tabular-nums">{formatPaise(b.totalPaise)}</p>
                    </div>
                    {b.canCancel && (
                      <Button variant="secondary" aria-label={`Cancel booking ${formatReference(b.id)} for ${b.event.name}`} onClick={() => setCancelling(b)}>
                        Cancel booking
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {cancelling && (
        <ConfirmDialog
          title="Cancel this booking?"
          confirmLabel="Yes, cancel booking"
          cancelLabel="Keep booking"
          onConfirm={confirmCancel}
          onClose={() => setCancelling(null)}
        >
          {cancelling.tickets} ticket{cancelling.tickets === 1 ? '' : 's'} for {cancelling.event.name} will be cancelled and the seats go back on sale.
        </ConfirmDialog>
      )}
    </>
  );
}
