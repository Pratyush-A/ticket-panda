import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';

interface TicketStepperProps {
  value: number;
  max: number;
  onChange: (value: number) => void;
}

/** Chooses how many tickets: never below 1, never above the seats left. */
export function TicketStepper({ value, max, onChange }: TicketStepperProps) {
  return (
    <div className="flex items-center gap-2">
      <Button variant="secondary" aria-label="Fewer tickets" className="w-11 px-0" disabled={value <= 1} onClick={() => onChange(value - 1)}>
        <Icon name="minus" size={20} />
      </Button>
      <span data-testid="ticket-count" aria-live="polite" className="min-w-10 text-center text-xl font-semibold tabular-nums">
        {value}
      </span>
      <Button variant="secondary" aria-label="More tickets" className="w-11 px-0" disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Icon name="plus" size={20} />
      </Button>
    </div>
  );
}
