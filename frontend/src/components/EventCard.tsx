import { Link } from 'react-router-dom';
import type { EventItem } from '../api/types';
import { categoryLabel, formatPaise, formatStart, seatsLabel } from '../lib/format';
import { Poster } from '../ui/Poster';

interface EventCardProps {
  event: EventItem;
  /** Use a type poster because this category's picture already shows in the same list. */
  typePoster?: boolean;
}

/**
 * An event: poster on top, details below. The whole card is one link, and the page wraps it in a list item.
 * The ticket stub look (notches, stamps) is kept for tickets people own, so a bought ticket stands apart.
 */
export function EventCard({ event, typePoster = false }: EventCardProps) {
  return (
    <Link to={`/events/${event.id}`} className="group block h-full overflow-hidden rounded-2xl bg-card ring-1 ring-line hover:ring-ink/40">
      <Poster event={event} type={typePoster} />
      <div className="px-4 pb-4 pt-3">
        <h2 className="line-clamp-2 text-[17px] font-semibold leading-snug group-hover:underline">{event.name}</h2>
        <p className="mt-1 text-sm text-ink-2">{formatStart(event.startsAt)}</p>
        <p className="text-sm text-muted">
          <span>{categoryLabel(event.category)}</span>
          <span className="block">{event.venue}</span>
        </p>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="font-semibold tabular-nums">{formatPaise(event.pricePaise)}</span>
          <span className={`text-sm ${event.seatsAvailable <= 10 ? 'font-medium text-danger' : 'text-muted'}`}>{seatsLabel(event.seatsAvailable)}</span>
        </div>
      </div>
    </Link>
  );
}
