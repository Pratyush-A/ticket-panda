import { Button } from '../ui/Button';

interface TicketStepperProps {
  value: number;
  max: number;
  onChange: (value: number) => void;
}

/** Chooses how many tickets: never below 1, never above the seats left. */
export function TicketStepper({ value, max, onChange }: TicketStepperProps) {
  return (
    <div className="flex items-center gap-3">
      <Button variant="secondary" aria-label="Fewer tickets" disabled={value <= 1} onClick={() => onChange(value - 1)}>
        −
      </Button>
      <span data-testid="ticket-count" aria-live="polite" className="min-w-8 text-center text-xl font-bold">
        {value}
      </span>
      <Button variant="secondary" aria-label="More tickets" disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </Button>
    </div>
  );
}
