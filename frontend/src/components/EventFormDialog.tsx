import { useState, type FormEvent } from 'react';
import { createEvent, updateEvent } from '../api/endpoints';
import type { ApiError } from '../api/client';
import type { EventItem } from '../api/types';
import { CATEGORIES, categoryLabel } from '../lib/format';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { Select } from '../ui/Select';

/** An ISO time as the "YYYY-MM-DDTHH:mm" local value a date-time input wants. */
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

interface Props {
  event?: EventItem;
  onSaved: (event: EventItem) => void;
  onClose: () => void;
}

/** Add a new event, or edit an existing one. Seats are only set when adding; later changes use Add seats. */
export function EventFormDialog({ event, onSaved, onClose }: Props) {
  const editing = Boolean(event);
  const [v, setV] = useState({
    code: event?.code ?? '',
    name: event?.name ?? '',
    venue: event?.venue ?? '',
    category: event?.category ?? '',
    startsAt: event ? toLocalInput(event.startsAt) : '',
    rupees: event ? String(event.pricePaise / 100) : '',
    seats: '',
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const set = (key: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [key]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    setFields({});
    // Rupees become whole paise, and the local time becomes a standard timestamp.
    // An empty box is sent as null so the server answers with its own message for that field.
    const common = {
      code: v.code,
      name: v.name,
      venue: v.venue,
      category: v.category,
      startsAt: v.startsAt ? new Date(v.startsAt).toISOString() : '',
      pricePaise: (v.rupees === '' ? null : Math.round(Number(v.rupees) * 100)) as number,
    };
    try {
      const { event: saved } = event
        ? await updateEvent(event.id, common)
        : await createEvent({ ...common, seatsAvailable: (v.seats === '' ? null : Number(v.seats)) as number });
      onSaved(saved);
    } catch (err) {
      const apiError = err as ApiError;
      setMessage(apiError.message);
      setFields(apiError.fields ?? {});
      setBusy(false);
    }
  }

  return (
    <Dialog title={editing ? 'Edit event' : 'Add event'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-3">
        <Field label="Event code" value={v.code} onChange={set('code')} error={fields.code} />
        <Field label="Name" value={v.name} onChange={set('name')} error={fields.name} />
        <Field label="Venue" value={v.venue} onChange={set('venue')} error={fields.venue} />
        <Select
          label="Category"
          value={v.category}
          onChange={set('category')}
          options={[{ value: '', label: 'Choose a category' }, ...CATEGORIES.map((c) => ({ value: c, label: categoryLabel(c) }))]}
        />
        {fields.category && <p className="text-sm text-danger">{fields.category}</p>}
        <Field label="Starts at" type="datetime-local" value={v.startsAt} onChange={set('startsAt')} error={fields.startsAt} />
        <Field label="Price per ticket (₹)" type="number" inputMode="decimal" min={0} step="any" value={v.rupees} onChange={set('rupees')} error={fields.pricePaise} />
        {!editing && <Field label="Seats available" type="number" inputMode="numeric" min={0} step={1} value={v.seats} onChange={set('seats')} error={fields.seatsAvailable} />}
        {message && (
          <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
            {message}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={busy} busyLabel="Saving…">
            {editing ? 'Save changes' : 'Add event'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
