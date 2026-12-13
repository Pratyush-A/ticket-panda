import { useState, type FormEvent } from 'react';
import { addSeats } from '../api/endpoints';
import type { ApiError } from '../api/client';
import type { EventItem } from '../api/types';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';

interface Props {
  event: EventItem;
  onSaved: (event: EventItem) => void;
  onClose: () => void;
}

export function AddSeatsDialog({ event, onSaved, onClose }: Props) {
  const [seats, setSeats] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onSaved((await addSeats(event.id, seats === '' ? (null as unknown as number) : Number(seats))).event);
    } catch (err) {
      const apiError = err as ApiError;
      setError(apiError.fields?.seats ?? apiError.message);
      setBusy(false);
    }
  }

  return (
    <Dialog title="Add seats" onClose={onClose}>
      <p className="mb-3 text-muted">{event.name} has {event.seatsAvailable} seats available now.</p>
      <form onSubmit={submit} noValidate className="space-y-3">
        <Field label="Seats to add" type="number" inputMode="numeric" min={1} step={1} value={seats} onChange={(e) => setSeats(e.target.value)} error={error} />
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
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
