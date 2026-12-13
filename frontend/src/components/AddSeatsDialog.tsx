import { useState, type FormEvent } from 'react';
import { addSeats } from '../api/endpoints';
import type { ApiError } from '../api/client';
import type { EventItem } from '../api/types';
import { seatsLabel } from '../lib/format';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { Select } from '../ui/Select';

interface Props {
  event: EventItem;
  onSaved: (event: EventItem) => void;
  onClose: () => void;
}

/** Seats belong to a section, so the admin picks which one gets more. */
export function AddSeatsDialog({ event, onSaved, onClose }: Props) {
  const [sectionId, setSectionId] = useState(String(event.sections[0]?.id ?? ''));
  const [seats, setSeats] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const section = event.sections.find((s) => String(s.id) === sectionId);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onSaved((await addSeats(event.id, Number(sectionId), seats === '' ? (null as unknown as number) : Number(seats))).event);
    } catch (err) {
      const apiError = err as ApiError;
      setError(apiError.fields?.seats ?? apiError.message);
      setBusy(false);
    }
  }

  return (
    <Dialog title="Add seats" onClose={onClose}>
      <p className="mb-4 text-ink-2">
        {event.name}: {section ? `${section.name} has ${seatsLabel(section.seatsAvailable).toLowerCase()}.` : 'no sections.'}
      </p>
      <form onSubmit={submit} noValidate className="space-y-3">
        <Select label="Section" value={sectionId} onChange={(e) => setSectionId(e.target.value)} options={event.sections.map((s) => ({ value: String(s.id), label: s.name }))} />
        <Field label="Seats to add" type="number" inputMode="numeric" min={1} step={1} value={seats} onChange={(e) => setSeats(e.target.value)} error={error} />
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={busy} busyLabel="Adding…">
            Add seats
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
