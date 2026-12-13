import { useState } from 'react';
/** The categories the posters are drawn for; anything else gets the neutral art. */
type Category = string;

const INK = '#191713';
const CARD = '#fefdfb';
const LEAF = '#9bd94a';
const TANGERINE = '#f88a3d';
const RAISED = '#ece9e1';
const SKY = '#0891c9';

/** A small, stable number from an id, so each event's art varies but never changes between visits. */
function seed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return Math.abs(h);
}

/**
 * Stand-in poster art, one art direction per category, drawn in the brand
 * palette with no text baked in. Real posters (or the Gemini ones from the
 * the original plan) replace it as soon as an event has an imageUrl.
 */
function Art({ category, id }: { category: Category; id: string }) {
  const s = seed(id);
  const tilt = (s % 21) - 10;
  const shift = (s % 60) - 30;
  switch (category) {
    case 'concert':
      return (
        <>
          <rect width="400" height="500" fill={INK} />
          {[150, 115, 80, 45].map((r, i) => (
            <circle key={r} cx={200 + shift} cy="205" r={r} fill="none" stroke={i % 2 ? TANGERINE : LEAF} strokeWidth="14" />
          ))}
          <circle cx={200 + shift} cy="205" r="18" fill={LEAF} />
          {Array.from({ length: 9 }, (_, i) => {
            const h = 40 + ((s >> i) % 7) * 18;
            return <rect key={i} x={24 + i * 42} y={500 - h} width="28" height={h} rx="4" fill={i % 3 === 0 ? TANGERINE : CARD} />;
          })}
        </>
      );
    case 'comedy':
      return (
        <>
          <rect width="400" height="500" fill={TANGERINE} />
          <circle cx={210 + shift / 2} cy="190" r="150" fill={CARD} opacity="0.9" />
          <g transform={`rotate(${tilt - 18} 200 250)`}>
            <rect x="182" y="215" width="36" height="230" rx="18" fill={INK} />
            <circle cx="200" cy="170" r="74" fill={INK} />
            {[-40, -20, 0, 20, 40].map((d) => (
              <line key={d} x1={200 + d} y1="105" x2={200 + d} y2="235" stroke={RAISED} strokeWidth="5" opacity="0.5" />
            ))}
          </g>
        </>
      );
    case 'theatre':
      return (
        <>
          <rect width="400" height="500" fill={INK} />
          <path d={`M${170 + shift} 0h60l120 500H50z`} fill={CARD} opacity="0.13" />
          <g transform={`rotate(${tilt} 200 300)`}>
            <circle cx="160" cy="300" r="78" fill={CARD} />
            <ellipse cx="135" cy="285" rx="13" ry="9" fill={INK} />
            <ellipse cx="185" cy="285" rx="13" ry="9" fill={INK} />
            <path d="M125 325q35 32 70 0" stroke={INK} strokeWidth="9" fill="none" strokeLinecap="round" />
            <circle cx="255" cy="335" r="70" fill={LEAF} />
            <ellipse cx="232" cy="322" rx="12" ry="8" fill={INK} />
            <ellipse cx="278" cy="322" rx="12" ry="8" fill={INK} />
            <path d="M228 372q27-24 54 0" stroke={INK} strokeWidth="8" fill="none" strokeLinecap="round" />
          </g>
        </>
      );
    case 'sports':
      return (
        <>
          <rect width="400" height="500" fill={LEAF} />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={-40} y={150 + i * 40} width={220 - i * 40} height="14" rx="7" fill={INK} opacity={0.75 - i * 0.15} transform={`rotate(-18 200 250)`} />
          ))}
          <g transform={`translate(${250 + shift / 2} 230) rotate(${tilt * 3})`}>
            <circle r="95" fill={INK} />
            <path d="M-60 -73q60 73 0 146M60 -73q-60 73 0 146" stroke={TANGERINE} strokeWidth="8" fill="none" />
          </g>
        </>
      );
    case 'cinema':
      return (
        <>
          <rect width="400" height="500" fill={INK} />
          <g transform={`rotate(${-24 + tilt} 200 250)`}>
            <rect x="-80" y="200" width="560" height="110" fill={CARD} />
            {Array.from({ length: 14 }, (_, i) => (
              <g key={i}>
                <rect x={-70 + i * 40} y="210" width="20" height="14" rx="3" fill={INK} />
                <rect x={-70 + i * 40} y="286" width="20" height="14" rx="3" fill={INK} />
              </g>
            ))}
          </g>
          <g transform={`translate(${290 + shift / 3} 115)`}>
            <circle r="72" fill={TANGERINE} />
            {[0, 72, 144, 216, 288].map((a) => (
              <circle key={a} cx={42 * Math.cos((a * Math.PI) / 180)} cy={42 * Math.sin((a * Math.PI) / 180)} r="14" fill={INK} />
            ))}
            <circle r="9" fill={INK} />
          </g>
        </>
      );
    case 'festival':
      return (
        <>
          <rect width="400" height="500" fill={INK} />
          <g transform={`translate(${200 + shift} 300)`} stroke={CARD} strokeWidth="5" fill="none" opacity="0.9">
            <circle r="130" />
            {Array.from({ length: 8 }, (_, i) => (
              <line key={i} x1="0" y1="0" x2={130 * Math.cos((i * Math.PI) / 4)} y2={130 * Math.sin((i * Math.PI) / 4)} />
            ))}
          </g>
          {[60, 120].map((y, row) =>
            Array.from({ length: 9 }, (_, i) => (
              <circle
                key={`${row}-${i}`}
                cx={20 + i * 45}
                cy={y + Math.sin(i / 1.4 + row) * 22}
                r="11"
                fill={[LEAF, TANGERINE, CARD][(i + row + s) % 3]}
              />
            )),
          )}
        </>
      );
    case 'workshop':
      return (
        <>
          <rect width="400" height="500" fill={RAISED} />
          {[150, 115, 80].map((rx, i) => (
            <ellipse key={rx} cx="200" cy="390" rx={rx} ry={rx / 3.2} fill="none" stroke={INK} strokeWidth="6" opacity={1 - i * 0.2} />
          ))}
          <path
            d={`M150 380c-20-60 10-110 25-150-5-20 0-30 25-30s30 10 25 30c15 40 45 90 25 150z`}
            fill={TANGERINE}
            stroke={INK}
            strokeWidth="6"
            transform={`rotate(${tilt / 2} 200 300)`}
          />
        </>
      );
    case 'conference':
      return (
        <>
          <rect width="400" height="500" fill={LEAF} />
          <rect x={60 + shift / 2} y="110" width="230" height="110" rx="26" fill={INK} />
          <rect x={120 - shift / 2} y="245" width="230" height="110" rx="26" fill={CARD} stroke={INK} strokeWidth="6" />
          <circle cx={150 - shift / 2} cy="300" r="10" fill={INK} />
          <circle cx={185 - shift / 2} cy="300" r="10" fill={INK} />
          <circle cx={220 - shift / 2} cy="300" r="10" fill={INK} />
        </>
      );
    default:
      return (
        <>
          <rect width="400" height="500" fill={RAISED} />
          <g transform={`rotate(${tilt - 8} 200 250)`}>
            <rect x="70" y="160" width="260" height="170" rx="18" fill={INK} />
            <rect x="250" y="160" width="80" height="170" rx="18" fill={LEAF} />
            <circle cx="250" cy="160" r="14" fill={RAISED} />
            <circle cx="250" cy="330" r="14" fill={RAISED} />
            <circle cx="150" cy="245" r="30" fill={SKY} />
          </g>
        </>
      );
  }
}

/** Gemini posters, one art direction per category (prompt recipe in TICKETPANDA_PLAN.md section 19). */
const CATEGORY_POSTER: Record<string, string | undefined> = {
  concert: '/posters/gigs.webp',
  comedy: '/posters/comedy.webp',
  theatre: '/posters/plays.webp',
  sports: '/posters/sports.webp',
  cinema: '/posters/cinema.webp',
  festival: '/posters/festivals.webp',
  workshop: '/posters/workshops.webp',
  conference: '/posters/conferences.webp',
};

/**
 * Type poster colours, one per category, taken from each world (night sky for gigs,
 * stage curtain for plays, pitch for sports). Kept out of the lime and orange of the
 * category pictures so a type poster never looks like a copy of one.
 */
const TYPE_POSTER: Record<string, { bg: string; fg: string }> = {
  concert: { bg: '#1e3a5f', fg: '#fdfefc' },
  comedy: { bg: '#f3c43c', fg: '#161915' },
  theatre: { bg: '#6e2430', fg: '#fdfefc' },
  sports: { bg: '#1f5f3e', fg: '#fdfefc' },
  cinema: { bg: '#2b2a29', fg: '#fdfefc' },
  festival: { bg: '#0f6e75', fg: '#fdfefc' },
  workshop: { bg: '#7d5230', fg: '#fdfefc' },
  conference: { bg: '#e3e7ec', fg: '#161915' },
  other: { bg: '#e3e7ec', fg: '#161915' },
};

const posterDay = (iso: string) => new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso));

/** A poster made of type: the show's name set big, the day at the foot, like a printed gig bill. */
function TypePoster({ name, startsAt, category }: { name: string; startsAt?: string; category: Category }) {
  const { bg, fg } = TYPE_POSTER[category] ?? TYPE_POSTER.other!;
  const long = name.length > 22;
  return (
    <div aria-hidden="true" className="flex h-full w-full flex-col justify-between p-[9%]" style={{ background: bg, color: fg }}>
      <p className={`font-semibold leading-[0.95] tracking-[-0.02em] [text-wrap:balance] ${long ? 'text-[clamp(1.25rem,7cqw,2.25rem)]' : 'text-[clamp(1.6rem,10cqw,3rem)]'}`}>{name}</p>
      {startsAt && <p className="text-sm font-medium opacity-90">{posterDay(startsAt)}</p>}
    </div>
  );
}

/**
 * The event's poster: its own image when it has one, then the category's
 * Gemini poster, then drawn category art if an image fails to load.
 * Always 4:5, the shape posters are printed in. Decorative: the name sits next to it as text.
 */
export function Poster({
  event,
  className = '',
  aspect = 'aspect-[4/5]',
  type = false,
}: {
  event: { id: string | number; category: Category; imageUrl?: string | null; name?: string; startsAt?: string };
  className?: string;
  /** 4:5 by default. A wider crop keeps the bottom, where poster art sits. */
  aspect?: string;
  /** Set the name as a type poster instead of the shared category picture (see lib/posters). */
  type?: boolean;
}) {
  const sources = [event.imageUrl, CATEGORY_POSTER[event.category]].filter((s): s is string => Boolean(s));
  const [failed, setFailed] = useState(0);
  if (type && !event.imageUrl && event.name) {
    return (
      <div className={`relative ${aspect} overflow-hidden [container-type:inline-size] ${className}`}>
        <TypePoster name={event.name} startsAt={event.startsAt} category={event.category} />
      </div>
    );
  }
  const src = sources[failed];
  return (
    <div className={`relative ${aspect} overflow-hidden bg-raised ${className}`}>
      {src ? (
        <img
          key={src}
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailed((n) => n + 1)}
          className="h-full w-full object-cover object-bottom"
        />
      ) : (
        <svg viewBox="0 0 400 500" preserveAspectRatio="xMidYMax slice" className="h-full w-full" aria-hidden="true" focusable="false">
          <Art category={event.category} id={String(event.id)} />
        </svg>
      )}
    </div>
  );
}
