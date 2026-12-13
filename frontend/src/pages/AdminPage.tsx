import { useEffect, useState } from 'react';
import { deleteEvent, searchEvents } from '../api/endpoints';
import type { EventItem } from '../api/types';
import { AddSeatsDialog } from '../components/AddSeatsDialog';
import { EventFormDialog } from '../components/EventFormDialog';
import { categoryLabel, formatPaise, formatStart, seatsLabel } from '../lib/format';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState } from '../ui/EmptyState';

type Open = { kind: 'add' } | { kind: 'edit' | 'seats' | 'delete'; event: EventItem } | null;

export default function AdminPage() {
  const [events, setEvents] = useState<EventItem[] | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<Open>(null);

  // The API lists upcoming events, so events that have already started do not appear here.
  useEffect(() => {
    searchEvents({})
      .then((r) => setEvents(r.events))
      .catch((e: Error) => setError(e.message));
  }, []);

  const replace = (saved: EventItem) => setEvents((list) => list?.map((e) => (e.id === saved.id ? saved : e)) ?? null);
  const close = () => setOpen(null);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-[-0.01em]">Manage events</h1>
        <Button onClick={() => setOpen({ kind: 'add' })}>Add event</Button>
      </div>

      <div className="mt-5">
        {error && <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-danger">{error}</p>}
        {!error && events === null && <div className="h-40 animate-pulse rounded-2xl bg-raised" aria-busy="true" aria-label="Loading events" />}
        {events?.length === 0 && <EmptyState title="No events yet. Add the first one." />}

        {events && events.length > 0 && (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card ring-1 ring-line">
            {events.map((event) => (
              <li key={event.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <div>
                  <p className="font-print text-sm tracking-wide text-muted">{event.code}</p>
                  <h2 className="text-lg font-semibold">{event.name}</h2>
                  <p className="text-ink-2">
                    {categoryLabel(event.category)}, {event.venue.name}, {event.venue.city}, {event.venue.state}
                  </p>
                  <p className="text-ink-2">{formatStart(event.startsAt)}</p>
                  <p className="text-muted">
                    From <span className="font-semibold tabular-nums text-ink">{formatPaise(event.fromPaise)}</span>, {event.sections.length} section{event.sections.length === 1 ? '' : 's'}, <span>{seatsLabel(event.seatsAvailable)}</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" aria-label={`Edit ${event.name}`} onClick={() => setOpen({ kind: 'edit', event })}>
                    Edit
                  </Button>
                  <Button variant="secondary" aria-label={`Add seats to ${event.name}`} onClick={() => setOpen({ kind: 'seats', event })}>
                    Add seats
                  </Button>
                  <Button variant="secondary" className="text-danger" aria-label={`Delete ${event.name}`} onClick={() => setOpen({ kind: 'delete', event })}>
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {open?.kind === 'add' && (
        <EventFormDialog
          onClose={close}
          onSaved={(saved) => {
            setEvents((list) => [...(list ?? []), saved].sort((a, b) => a.startsAt.localeCompare(b.startsAt)));
            close();
          }}
        />
      )}
      {open?.kind === 'edit' && (
        <EventFormDialog
          event={open.event}
          onClose={close}
          onSaved={(saved) => {
            replace(saved);
            close();
          }}
        />
      )}
      {open?.kind === 'seats' && (
        <AddSeatsDialog
          event={open.event}
          onClose={close}
          onSaved={(saved) => {
            replace(saved);
            close();
          }}
        />
      )}
      {open?.kind === 'delete' && (
        <ConfirmDialog
          title={`Delete ${open.event.name}?`}
          confirmLabel="Yes, delete event"
          cancelLabel="Keep event"
          onClose={close}
          onConfirm={async () => {
            await deleteEvent(open.event.id);
            setEvents((list) => list?.filter((e) => e.id !== open.event.id) ?? null);
            close();
          }}
        >
          This removes the event for good. An event that already has bookings cannot be deleted.
        </ConfirmDialog>
      )}
    </>
  );
}
