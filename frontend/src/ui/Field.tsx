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
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[15px] font-medium">
        {label}
      </label>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? messageId : undefined} className={`input ${className}`} {...input} />
      {(error || hint) && (
        <p id={messageId} className={`text-sm ${error ? 'text-danger' : 'text-ink-2'}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
