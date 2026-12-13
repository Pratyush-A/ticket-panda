import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { createEvent, thumbnailSrc, updateEvent } from '../api/endpoints';
import type { ApiError } from '../api/client';
import type { EventItem } from '../api/types';
import { CATEGORIES, STATES, categoryLabel, formatPaise } from '../lib/format';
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

/** An empty box is sent as null so the server answers with its own message for that field. */
const paise = (rupees: string) => (rupees.trim() === '' ? null : Math.round(Number(rupees) * 100)) as number;
const whole = (text: string) => (text.trim() === '' ? null : Number(text)) as number;
const rupeesText = (p: number) => String(p / 100);

const MAX_PICTURE_BYTES = 300 * 1024;
const PICTURE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

interface GroupRow {
  key: number;
  min: string;
  rupees: string;
}
interface SectionRow {
  key: number;
  /** Set when editing: the saved section this row changes. */
  id?: number;
  name: string;
  seats: string;
  rupees: string;
  groups: GroupRow[];
}

interface Props {
  event?: EventItem;
  onSaved: (event: EventItem) => void;
  onClose: () => void;
}

/** "₹285 each, saves ₹30": what the group's total works out to per ticket, and what it saves against single tickets. */
function groupHint(section: SectionRow, group: GroupRow): string | undefined {
  const size = Number(group.min);
  const total = Number(group.rupees);
  const single = Number(section.rupees);
  if (!Number.isInteger(size) || size < 2 || group.rupees.trim() === '' || !Number.isFinite(total) || total < 0) return undefined;
  const totalPaise = Math.round(total * 100);
  const each = formatPaise(Math.round(totalPaise / size));
  const exact = totalPaise % size === 0;
  const saving = Number.isFinite(single) && section.rupees.trim() !== '' ? Math.round(single * 100) * size - totalPaise : 0;
  return `${exact ? '' : 'about '}${each} each${saving > 0 ? `, saves ${formatPaise(saving)}` : ''}`;
}

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('That picture could not be read.'));
    reader.readAsDataURL(file);
  });

/**
 * Add a new event, or edit one. When adding, the admin sets the venue, the sections (each with its own
 * seats, single price and group prices) and an optional picture; the event code is made by the server.
 * When editing, seats, section names and the code stay as they are; later seats go in with Add seats.
 */
const MOVIE_LAYERS = ['Standard', 'Prime', 'Recliner'];
const MOVIE_SEATS = 50;

export function EventFormDialog({ event, onSaved, onClose }: Props) {
  const editing = Boolean(event);
  const nextKey = useRef(1);
  const newKey = () => nextKey.current++;

  const [v, setV] = useState({
    name: event?.name ?? '',
    category: event?.category ?? '',
    screen: event?.screen != null ? String(event.screen) : '',
    trailerUrl: event?.trailerUrl ?? '',
    startsAt: event ? toLocalInput(event.startsAt) : '',
    venueName: event?.venue.name ?? '',
    addressLine1: event?.venue.addressLine1 ?? '',
    addressLine2: event?.venue.addressLine2 ?? '',
    addressLine3: event?.venue.addressLine3 ?? '',
    city: event?.venue.city ?? '',
    state: event?.venue.state ?? '',
    pincode: event?.venue.pincode ?? '',
  });
  const [sections, setSections] = useState<SectionRow[]>(() =>
    event
      ? event.sections.map((s) => ({
          key: newKey(),
          id: s.id,
          name: s.name,
          seats: '',
          rupees: rupeesText(s.pricePaise),
          groups: s.groupPrices.map((g) => ({ key: newKey(), min: String(g.tickets), rupees: rupeesText(g.totalPaise) })),
        }))
      : [{ key: newKey(), name: '', seats: '', rupees: '', groups: [] }],
  );
  const isMovie = v.category === 'movie';
  const movieSections = (): SectionRow[] => MOVIE_LAYERS.map((name) => ({ key: newKey(), name, seats: String(MOVIE_SEATS), rupees: '', groups: [] }));
  /** Picking Movie sets up the three fixed layers of 50 seats; leaving it goes back to one blank section. */
  function chooseCategory(e: ChangeEvent<HTMLSelectElement>) {
    const category = e.target.value;
    setV({ ...v, category });
    if (editing) return;
    if (category === 'movie' && !isMovie) setSections(movieSections());
    if (category !== 'movie' && isMovie) setSections([{ key: newKey(), name: '', seats: '', rupees: '', groups: [] }]);
  }
  /** undefined: leave the saved picture alone; null: remove it; string: a new picture as a data address. */
  const [picture, setPicture] = useState<string | null | undefined>(undefined);
  const [pictureError, setPictureError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});

  // Server messages that no box above shows, so a refusal never says "fix the highlighted fields" with nothing highlighted.
  const placed = (key: string) =>
    /^(name|category|screen|trailerUrl|startsAt|thumbnail|sections)$/.test(key) ||
    /^venue\.(name|addressLine[123]|city|state|pincode)$/.test(key) ||
    /^sections\.\d+\.(name|seats|pricePaise|groupPrices|groupPrices\.\d+\.(tickets|totalPaise))$/.test(key);
  const unplaced = Object.entries(fields).filter(([key]) => !placed(key));

  const set = (key: keyof typeof v) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [key]: e.target.value });
  const patchSection = (key: number, patch: Partial<SectionRow>) => setSections((list) => list.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  const patchGroup = (sectionKey: number, groupKey: number, patch: Partial<GroupRow>) =>
    setSections((list) => list.map((s) => (s.key === sectionKey ? { ...s, groups: s.groups.map((g) => (g.key === groupKey ? { ...g, ...patch } : g)) } : s)));

  const shownPicture = picture === undefined ? (event ? thumbnailSrc(event) : undefined) : picture === null ? undefined : picture;

  async function choosePicture(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPictureError('');
    if (!PICTURE_TYPES.includes(file.type)) return setPictureError('Use a PNG, JPEG or WebP picture.');
    if (file.size > MAX_PICTURE_BYTES) return setPictureError('Use a picture under 300 KB. A smaller or more compressed copy works.');
    try {
      setPicture(await readAsDataUrl(file));
    } catch (err) {
      setPictureError((err as Error).message);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    setFields({});
    const common = {
      name: v.name,
      category: v.category,
      ...(isMovie ? { screen: whole(v.screen) } : {}),
      ...(isMovie && v.trailerUrl.trim() ? { trailerUrl: v.trailerUrl.trim() } : {}),
      // The local time becomes a standard timestamp.
      startsAt: v.startsAt ? new Date(v.startsAt).toISOString() : '',
      venue: {
        name: v.venueName,
        addressLine1: v.addressLine1,
        addressLine2: v.addressLine2,
        addressLine3: v.addressLine3,
        city: v.city,
        state: v.state,
        pincode: v.pincode,
      },
    };
    const groupPrices = (s: SectionRow) => s.groups.map((g) => ({ tickets: whole(g.min), totalPaise: paise(g.rupees) }));
    try {
      const { event: saved } = event
        ? await updateEvent(event.id, {
            ...common,
            // Clearing the box removes the trailer.
            ...(isMovie ? { trailerUrl: v.trailerUrl.trim() || null } : {}),
            sections: sections.map((s) => ({ id: s.id as number, pricePaise: paise(s.rupees), groupPrices: groupPrices(s) })),
            ...(picture !== undefined ? { thumbnail: picture } : {}),
          })
        : await createEvent({
            ...common,
            sections: sections.map((s) => ({ name: s.name, seats: whole(s.seats), pricePaise: paise(s.rupees), groupPrices: groupPrices(s) })),
            ...(typeof picture === 'string' ? { thumbnail: picture } : {}),
          });
      onSaved(saved);
    } catch (err) {
      const apiError = err as ApiError;
      setMessage(apiError.message);
      setFields(apiError.fields ?? {});
      setBusy(false);
    }
  }

  return (
    <Dialog title={editing ? 'Edit event' : 'Add event'} onClose={onClose} wide>
      <form onSubmit={submit} noValidate className="space-y-4">
        {!editing && <p className="text-sm text-ink-2">The event code is made for you when you save, and it is never reused.</p>}

        <Field label="Name" value={v.name} onChange={set('name')} error={fields.name} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Category"
            value={v.category}
            onChange={chooseCategory}
            error={fields.category}
            disabled={editing && event?.category === 'movie'}
            options={[{ value: '', label: 'Choose a category' }, ...CATEGORIES.filter((c) => c !== 'movie' || !editing || event?.category === 'movie').map((c) => ({ value: c, label: categoryLabel(c) }))]}
          />
          <Field label="Starts at" type="datetime-local" value={v.startsAt} onChange={set('startsAt')} error={fields.startsAt} />
        </div>

        {isMovie && (
          <div className="space-y-2">
            <Select
              label="Screen"
              value={v.screen}
              onChange={set('screen')}
              error={fields.screen}
              options={[{ value: '', label: 'Choose a screen' }, ...[1, 2, 3].map((n) => ({ value: String(n), label: `Screen ${n}` }))]}
            />
            <Field label="Trailer link (YouTube)" type="url" inputMode="url" placeholder="https://youtu.be/…" value={v.trailerUrl} onChange={set('trailerUrl')} error={fields.trailerUrl} hint="Optional. Customers can watch it from the movie page." />
            <p className="text-sm text-ink-2">Every screen has three layers of 50 seats, 150 in all. A customer books seats in one layer at a time.</p>
          </div>
        )}

        <fieldset className="space-y-3">
          <legend className="text-[15px] font-semibold">Venue</legend>
          <Field label="Venue name" value={v.venueName} onChange={set('venueName')} error={fields['venue.name']} />
          <Field label="Address line 1" value={v.addressLine1} onChange={set('addressLine1')} error={fields['venue.addressLine1']} />
          <Field label="Address line 2" value={v.addressLine2} onChange={set('addressLine2')} error={fields['venue.addressLine2']} />
          <Field label="Address line 3" value={v.addressLine3} onChange={set('addressLine3')} error={fields['venue.addressLine3']} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="City" value={v.city} onChange={set('city')} error={fields['venue.city']} />
            <Select
              label="State"
              value={v.state}
              onChange={set('state')}
              error={fields['venue.state']}
              options={[{ value: '', label: 'Choose a state' }, ...STATES.map((x) => ({ value: x, label: x }))]}
            />
            <Field label="Pincode" inputMode="numeric" value={v.pincode} onChange={set('pincode')} error={fields['venue.pincode']} />
          </div>
        </fieldset>

        <div className="space-y-3">
          <p className="text-[15px] font-semibold">Tickets</p>
          <p className="text-sm text-ink-2">
            Each section, such as Corner A or Balcony, has its own seats and price. Add a group price to give a discount when a customer books that many tickets together. Enter the total for the whole group: for example 2 tickets for ₹570 when one ticket is ₹300. The largest group size is also the most tickets one booking can hold, so a customer who wants more makes a second booking. A section with no group price has no such limit.
          </p>
          {sections.map((s, i) => (
            <fieldset key={s.key} className="space-y-3 rounded-xl p-4 ring-1 ring-line">
              <legend className="px-1 font-medium">{editing || isMovie ? s.name : `Section ${i + 1}`}</legend>
              {isMovie && !editing && <p className="text-sm text-ink-2">{MOVIE_SEATS} seats</p>}
              {!editing && !isMovie && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Section name" value={s.name} onChange={(e) => patchSection(s.key, { name: e.target.value })} error={fields[`sections.${i}.name`]} />
                  <Field
                    label="Seats"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    value={s.seats}
                    onChange={(e) => patchSection(s.key, { seats: e.target.value })}
                    error={fields[`sections.${i}.seats`]}
                  />
                </div>
              )}
              <Field
                label="Price per ticket (₹)"
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                value={s.rupees}
                onChange={(e) => patchSection(s.key, { rupees: e.target.value })}
                error={fields[`sections.${i}.pricePaise`]}
              />
              {s.groups.map((g, j) => (
                <div key={g.key} className="grid grid-cols-2 items-start gap-3">
                  <Field
                    label="Tickets in the group"
                    type="number"
                    inputMode="numeric"
                    min={2}
                    step={1}
                    value={g.min}
                    onChange={(e) => patchGroup(s.key, g.key, { min: e.target.value })}
                    error={fields[`sections.${i}.groupPrices.${j}.tickets`]}
                  />
                  <Field
                    label="Total for the group (₹)"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={g.rupees}
                    onChange={(e) => patchGroup(s.key, g.key, { rupees: e.target.value })}
                    error={fields[`sections.${i}.groupPrices.${j}.totalPaise`]}
                    hint={groupHint(s, g)}
                  />
                  <Button variant="quiet" className="col-span-2 -ml-4 justify-self-start" onClick={() => patchSection(s.key, { groups: s.groups.filter((x) => x.key !== g.key) })}>
                    Remove group price
                  </Button>
                </div>
              ))}
              {fields[`sections.${i}.groupPrices`] && <p className="text-sm text-danger">{fields[`sections.${i}.groupPrices`]}</p>}
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => patchSection(s.key, { groups: [...s.groups, { key: newKey(), min: '', rupees: '' }] })}>
                  Add group price
                </Button>
                {!editing && !isMovie && sections.length > 1 && (
                  <Button variant="quiet" onClick={() => setSections((list) => list.filter((x) => x.key !== s.key))}>
                    Remove section
                  </Button>
                )}
              </div>
            </fieldset>
          ))}
          {fields.sections && <p className="text-sm text-danger">{fields.sections}</p>}
          {!editing && !isMovie && (
            <Button variant="secondary" onClick={() => setSections((list) => [...list, { key: newKey(), name: '', seats: '', rupees: '', groups: [] }])}>
              Add section
            </Button>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-[15px] font-semibold">Thumbnail</p>
          {shownPicture && <img src={shownPicture} alt="Thumbnail preview" className="max-h-48 rounded-xl ring-1 ring-line" />}
          <div className="flex flex-wrap items-center gap-2">
            <input id="thumbnail-file" type="file" aria-label="Thumbnail image" accept={PICTURE_TYPES.join(',')} onChange={(e) => void choosePicture(e)} className="peer sr-only" />
            <label htmlFor="thumbnail-file" className="btn-line cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-ink/40">
              {shownPicture ? 'Change picture' : 'Add thumbnail'}
            </label>
            {shownPicture && (
              <Button variant="quiet" onClick={() => setPicture(null)}>
                Remove thumbnail
              </Button>
            )}
          </div>
          <p className="text-sm text-ink-2">Optional. Formats PNG/JPEG/WebP, size up to 300 KB. Without one, the event shows a poster for its category.</p>
          {(pictureError || fields.thumbnail) && <p className="text-sm text-danger">{pictureError || fields.thumbnail}</p>}
        </div>

        {message && (
          <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
            {message}
          </p>
        )}
        {unplaced.length > 0 && (
          <ul className="space-y-1 text-sm text-danger">
            {unplaced.map(([key, text]) => (
              <li key={key}>
                {key.replace(/\./g, ' › ')}: {text}
              </li>
            ))}
          </ul>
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
