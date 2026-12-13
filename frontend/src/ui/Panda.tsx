export type PandaMood = 'happy' | 'think' | 'sleep';

/**
 * The TicketPanda mascot. Shows up in empty states, the AI helper and the
 * login, never on top of content. Decorative unless given a label.
 */
export function Panda({ size = 64, mood = 'happy', label }: { size?: number; mood?: PandaMood; label?: string }) {
  const ink = 'var(--color-ink)';
  const card = 'var(--color-card)';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <circle cx="28" cy="30" r="17" fill={ink} />
      <circle cx="92" cy="30" r="17" fill={ink} />
      <ellipse cx="60" cy="66" rx="45" ry="41" fill={card} stroke={ink} strokeWidth="3.5" />
      <ellipse cx="42" cy="62" rx="11" ry="14.5" fill={ink} transform="rotate(-28 42 62)" />
      <ellipse cx="78" cy="62" rx="11" ry="14.5" fill={ink} transform="rotate(28 78 62)" />
      {mood === 'sleep' ? (
        <g stroke={card} strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M38 63q5 4 10 0" />
          <path d="M72 63q5 4 10 0" />
        </g>
      ) : (
        <g>
          <circle cx={mood === 'think' ? 45 : 44} cy={mood === 'think' ? 57 : 60} r="5" fill={card} />
          <circle cx={mood === 'think' ? 77 : 76} cy={mood === 'think' ? 57 : 60} r="5" fill={card} />
          <circle cx={mood === 'think' ? 46.5 : 45} cy={mood === 'think' ? 55.5 : 60.5} r="2.2" fill={ink} />
          <circle cx={mood === 'think' ? 78.5 : 77} cy={mood === 'think' ? 55.5 : 60.5} r="2.2" fill={ink} />
        </g>
      )}
      <path d="M54 75h12l-6 6z" fill={ink} strokeLinejoin="round" stroke={ink} strokeWidth="2" />
      {mood === 'happy' && <path d="M51 85q9 8 18 0" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />}
      {mood === 'think' && <path d="M53 87h14" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />}
      {mood === 'sleep' && <path d="M55 87q5 3 10 0" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />}
      <circle cx="31" cy="80" r="5" fill="var(--color-tangerine)" opacity="0.55" />
      <circle cx="89" cy="80" r="5" fill="var(--color-tangerine)" opacity="0.55" />
    </svg>
  );
}
