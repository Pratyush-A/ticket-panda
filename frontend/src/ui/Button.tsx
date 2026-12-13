import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger';

/** The house button styles live in index.css: one pine primary, or a card with an edge. There is no black button. */
const VARIANTS: Record<Variant, string> = {
  primary: 'btn-primary',
  secondary: 'btn-line',
  quiet: 'btn-quiet',
  danger: 'btn-danger',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  /** While true the button is disabled and shows busyLabel, so a slow connection cannot cause a double submit. */
  busy?: boolean;
  busyLabel?: string;
}

/** Every button in the app is this one: 44px tall, 12px corners, visible focus, press feedback on pointer-down. */
export function Button({ variant = 'primary', busy = false, busyLabel, className = '', type = 'button', disabled, children, ...rest }: ButtonProps) {
  return (
    <button type={type} disabled={disabled || busy} className={`min-h-11 min-w-11 ${VARIANTS[variant]} ${className}`} {...rest}>
      {busy && busyLabel ? busyLabel : children}
    </button>
  );
}
