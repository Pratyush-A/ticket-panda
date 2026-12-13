import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-pine text-paper hover:bg-pine-deep',
  secondary: 'bg-sheet text-ink border border-edge hover:bg-wash',
  quiet: 'text-pine hover:bg-wash',
  danger: 'bg-sheet text-danger border border-danger hover:bg-wash',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  /** While true the button is disabled and shows busyLabel, so a slow connection cannot cause a double submit. */
  busy?: boolean;
  busyLabel?: string;
}

/** Every button in the app is this one: 44px tall, visible focus (from index.css), press feedback. */
export function Button({ variant = 'primary', busy = false, busyLabel, className = '', type = 'button', disabled, children, ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-control px-4 text-base font-semibold transition duration-150 active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100 ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {busy && busyLabel ? busyLabel : children}
    </button>
  );
}
