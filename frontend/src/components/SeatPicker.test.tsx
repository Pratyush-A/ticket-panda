import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SeatPicker } from './SeatPicker';

const layers = [
  { sectionId: 11, name: 'Standard', note: '₹250' },
  { sectionId: 12, name: 'Prime', note: '₹400' },
  { sectionId: 13, name: 'Recliner', note: '₹550' },
];

function setup(over: Partial<React.ComponentProps<typeof SeatPicker>> = {}) {
  const onToggle = vi.fn();
  render(<SeatPicker layers={layers} taken={['F2']} selected={[]} onToggle={onToggle} {...over} />);
  return { onToggle };
}

describe('SeatPicker', () => {
  it('shows all 150 seats of the hall, whatever the type', () => {
    setup();
    expect(screen.getAllByRole('button', { name: /^Seat / })).toHaveLength(150);
    for (const seat of ['A1', 'F1', 'K1', 'O10']) expect(screen.getByRole('button', { name: new RegExp(`^Seat ${seat}`) })).toBeInTheDocument();
  });

  it('names each layer and its price above its rows', () => {
    setup();
    for (const [name, note] of [['Standard', '₹250'], ['Prime', '₹400'], ['Recliner', '₹550']] as const) {
      const heading = screen.getByRole('heading', { name: new RegExp(name) });
      expect(heading).toHaveTextContent(note);
    }
  });

  it('shows the screen, so people know which way they face', () => {
    setup();
    expect(screen.getByText(/screen this way/i)).toBeInTheDocument();
  });

  it('disables a taken seat and says so', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Seat F2, taken' })).toBeDisabled();
  });

  it('calls onToggle with the seat that was clicked, in any layer', async () => {
    const { onToggle } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Seat F3' }));
    await userEvent.click(screen.getByRole('button', { name: 'Seat K9' }));
    expect(onToggle.mock.calls).toEqual([['F3'], ['K9']]);
  });

  it('marks chosen seats as pressed', () => {
    setup({ selected: ['F4', 'A1'] });
    expect(screen.getByRole('button', { name: 'Seat F4' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Seat A1' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Seat F5' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('disables seats the page says are blocked, but never a chosen one', () => {
    setup({ selected: ['A1'], isBlocked: (seat) => seat.startsWith('A') });
    expect(screen.getByRole('button', { name: 'Seat A2' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Seat A1' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Seat B1' })).toBeEnabled();
  });
});
