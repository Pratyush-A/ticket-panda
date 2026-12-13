import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { filterOptions, searchEvents } from '../api/endpoints';
import type { EventItem, SearchFilters } from '../api/types';
import { CATEGORIES, categoryLabel } from '../lib/format';
import { Button } from '../ui/Button';
import { EventCard } from '../components/EventCard';
import { EmptyState } from '../ui/EmptyState';
import { Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { typePosterIds } from '../lib/posters';
import { Select } from '../ui/Select';

const EMPTY = { name: '', venue: '', city: '', state: '', category: '', minRupees: '', maxRupees: '', from: '', to: '' };
type FormValues = typeof EMPTY;

const toPaise = (rupees: string) => (rupees.trim() === '' || Number.isNaN(Number(rupees)) ? '' : Math.round(Number(rupees) * 100));

/** Turns what the person typed into the API's filters: rupees to paise, whole days to a start and end time. */
function toFilters(v: FormValues): SearchFilters {
  return {
    name: v.name,
    venue: v.venue,
    city: v.city,
    state: v.state,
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
  const [places, setPlaces] = useState<{ cities: string[]; states: string[] }>({ cities: [], states: [] });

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
    // The lists are a convenience; if they cannot load, the filters stay empty and search still works.
    filterOptions()
      .then(setPlaces)
      .catch(() => undefined);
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

  const typePosters = typePosterIds(events ?? []);

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-[-0.01em]">Upcoming events</h1>

      <form onSubmit={submit} role="search" aria-label="Find events" className="mt-4 space-y-3 border-b border-line pb-6">
        <div className="flex items-stretch gap-2">
          <div className="relative flex-1">
            <label htmlFor="events-name" className="sr-only">
              Search by name
            </label>
            <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
            <input id="events-name" name="name" type="search" autoComplete="off" placeholder="Search by event name" className="input min-h-13 pl-12 text-lg" value={values.name} onChange={set('name')} />
          </div>
          <Button type="submit" className="min-h-13">
            Search
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Select label="State" value={values.state} onChange={set('state')} options={[{ value: '', label: 'All states' }, ...places.states.map((x) => ({ value: x, label: x }))]} />
          <Select label="City" value={values.city} onChange={set('city')} options={[{ value: '', label: 'All cities' }, ...places.cities.map((x) => ({ value: x, label: x }))]} />
          <Field label="Venue" name="venue" value={values.venue} onChange={set('venue')} />
        </div>
        <details>
          <summary className="chip cursor-pointer list-none [&::-webkit-details-marker]:hidden">More filters</summary>
          <div className="grid gap-3 pt-4 sm:grid-cols-2">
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
        <Button variant="quiet" onClick={clear} className="-ml-4">
          Clear filters
        </Button>
      </form>

      <div className="mt-6" aria-live="polite">
        {error && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-danger/10 px-4 py-3 text-danger">
            <p>{error}</p>
            <Button variant="secondary" onClick={() => void load(values)}>
              Retry
            </Button>
          </div>
        )}
        {!error && events === null && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4" aria-busy="true" aria-label="Loading events">
            {[0, 1, 2, 3].map((n) => (
              <div key={n} className="aspect-[4/6] animate-pulse rounded-2xl bg-raised" />
            ))}
          </div>
        )}
        {events?.length === 0 && (
          <EmptyState title="No events match your search." mood="think">
            Try fewer filters.
          </EmptyState>
        )}
        {events && events.length > 0 && (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
            {events.map((event) => (
              <li key={event.id}>
                <EventCard event={event} typePoster={typePosters.has(event.id)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
