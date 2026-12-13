import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { cancelBooking, myBookings } from '../api/endpoints';
import type { BookingWithEvent } from '../api/types';
import { formatPaise, formatReference, formatStart } from '../lib/format';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';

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
      <h1 className="mb-4 text-3xl font-bold">My bookings</h1>
      {error && <p role="alert" className="font-semibold text-danger">{error}</p>}
      {!error && bookings === null && <p className="text-muted">Loading your bookings…</p>}

      {bookings?.length === 0 && (
        <p className="text-muted">
          No bookings yet.{' '}
          <Link to="/" className="inline-flex min-h-11 items-center font-semibold text-pine underline">
            Browse events
          </Link>
        </p>
      )}

      {bookings && bookings.length > 0 && (
        <ul>
          {bookings.map((b) => (
            <li key={b.id} className="flex flex-col gap-3 border-b border-line py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-bold tracking-wide text-pine">{formatReference(b.id)}</p>
                <h2 className="text-lg font-bold">{b.event.name}</h2>
                <p className="text-muted">
                  {b.event.venue} · {formatStart(b.event.startsAt)}
                </p>
                <p className="text-muted">
                  {b.tickets} ticket{b.tickets === 1 ? '' : 's'} · <span className="font-semibold text-ink">{formatPaise(b.totalPaise)}</span>
                </p>
                <p className={`font-semibold ${b.status === 'cancelled' ? 'text-muted line-through' : 'text-pine'}`}>
                  {b.status === 'cancelled' ? 'Cancelled' : 'Confirmed'}
                </p>
              </div>
              {b.canCancel && (
                <Button variant="secondary" aria-label={`Cancel booking ${formatReference(b.id)} for ${b.event.name}`} onClick={() => setCancelling(b)}>
                  Cancel booking
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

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
