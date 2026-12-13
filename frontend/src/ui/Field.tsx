import { useId, type InputHTMLAttributes } from 'react';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  /** Message from the server or from checking the input, shown right under it. */
  error?: string;
  hint?: string;
}

/** A labelled input. The label is tied to the input and the error is read out with it. */
export function Field({ label, error, hint, className = '', ...input }: FieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? messageId : undefined}
        className={`min-h-11 w-full rounded-control border bg-sheet px-3 text-base text-ink placeholder:text-muted ${error ? 'border-danger' : 'border-edge'} ${className}`}
        {...input}
      />
      {(error || hint) && (
        <p id={messageId} className={`mt-1 text-sm ${error ? 'text-danger' : 'text-muted'}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
