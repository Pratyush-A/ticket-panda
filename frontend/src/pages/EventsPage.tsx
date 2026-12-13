import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { searchEvents } from '../api/endpoints';
import type { EventItem, SearchFilters } from '../api/types';
import { CATEGORIES, categoryLabel, formatPaise, formatStart, seatsLabel } from '../lib/format';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Select } from '../ui/Select';

const EMPTY = { name: '', venue: '', category: '', minRupees: '', maxRupees: '', from: '', to: '' };
type FormValues = typeof EMPTY;

const toPaise = (rupees: string) => (rupees.trim() === '' || Number.isNaN(Number(rupees)) ? '' : Math.round(Number(rupees) * 100));

/** Turns what the person typed into the API's filters: rupees to paise, whole days to a start and end time. */
function toFilters(v: FormValues): SearchFilters {
  return {
    name: v.name,
    venue: v.venue,
    category: v.category,
    minPrice: toPaise(v.minRupees),
    maxPrice: toPaise(v.maxRupees),
    from: v.from ? new Date(`${v.from}T00:00:00`).toISOString() : '',
    to: v.to ? new Date(`${v.to}T23:59:59.999`).toISOString() : '',
  };
}

export default function EventsPage() {
  const [values, setValues] = useState<FormValues>(EMPTY);
  const [events, setEvents] = useState<EventItem[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async (v: FormValues) => {
    setEvents(null);
    setError('');
    try {
      setEvents((await searchEvents(toFilters(v))).events);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void load(EMPTY);
  }, [load]);

  const set = (key: keyof FormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setValues({ ...values, [key]: e.target.value });

  function submit(e: FormEvent) {
    e.preventDefault();
    void load(values);
  }

  function clear() {
    setValues(EMPTY);
    void load(EMPTY);
  }

  return (
    <>
      <h1 className="mb-4 text-3xl font-bold">Upcoming events</h1>

      <form onSubmit={submit} role="search" aria-label="Find events" className="mb-6 space-y-3 border-b border-line pb-6">
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Field label="Search by name" name="name" value={values.name} onChange={set('name')} />
          </div>
          <Button type="submit">Search</Button>
        </div>
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-pine">More filters</summary>
          <div className="grid gap-3 pt-2 sm:grid-cols-2">
            <Field label="Venue" name="venue" value={values.venue} onChange={set('venue')} />
            <Select
              label="Category"
              value={values.category}
              onChange={set('category')}
              options={[{ value: '', label: 'All categories' }, ...CATEGORIES.map((c) => ({ value: c, label: categoryLabel(c) }))]}
            />
            <Field label="From date" name="from" type="date" value={values.from} onChange={set('from')} />
            <Field label="To date" name="to" type="date" value={values.to} onChange={set('to')} />
            <Field label="Lowest price (₹)" name="minRupees" type="number" inputMode="decimal" min={0} step="any" value={values.minRupees} onChange={set('minRupees')} />
            <Field label="Highest price (₹)" name="maxRupees" type="number" inputMode="decimal" min={0} step="any" value={values.maxRupees} onChange={set('maxRupees')} />
          </div>
        </details>
        <Button variant="quiet" onClick={clear}>
          Clear filters
        </Button>
      </form>

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-danger">
          <p className="font-semibold">{error}</p>
          <Button variant="secondary" onClick={() => void load(values)}>
            Retry
          </Button>
        </div>
      )}
      {!error && events === null && <p className="text-muted">Loading events…</p>}
      {events?.length === 0 && <p className="text-muted">No events match your search. Try fewer filters.</p>}

      {events && events.length > 0 && (
        <ul>
          {events.map((event) => (
            <li key={event.id} className="border-b border-line">
              <Link to={`/events/${event.id}`} className="flex min-h-11 flex-col gap-1 py-4 hover:bg-wash sm:flex-row sm:items-center sm:justify-between">
                <span>
                  <h2 className="text-lg font-bold">{event.name}</h2>
                  <span className="block text-muted">
                    <span className="font-semibold text-ink">{categoryLabel(event.category)}</span> · {event.venue}
                  </span>
                  <span className="block text-muted">{formatStart(event.startsAt)}</span>
                </span>
                <span className="sm:text-right">
                  <span className="block text-lg font-bold">{formatPaise(event.pricePaise)}</span>
                  <span className={`block text-sm ${event.seatsAvailable <= 10 ? 'font-semibold text-danger' : 'text-muted'}`}>{seatsLabel(event.seatsAvailable)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
