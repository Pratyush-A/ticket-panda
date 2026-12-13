import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SeatPicker } from './SeatPicker';

const layers = [
  { sectionId: 11, name: 'Standard' },
  { sectionId: 12, name: 'Prime' },
  { sectionId: 13, name: 'Recliner' },
];

function setup(over: Partial<React.ComponentProps<typeof SeatPicker>> = {}) {
  const onToggle = vi.fn();
  render(<SeatPicker layers={layers} sectionId={12} taken={['F2']} selected={[]} max={2} onToggle={onToggle} {...over} />);
  return { onToggle };
}

describe('SeatPicker', () => {
  it('shows the 50 seats of the chosen layer only', () => {
    setup();
    expect(screen.getAllByRole('button', { name: /^Seat / })).toHaveLength(50);
    expect(screen.getByRole('button', { name: 'Seat F1' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Seat A1' })).not.toBeInTheDocument();
  });

  it('shows the screen, so people know which way they face', () => {
    setup();
    expect(screen.getByText(/screen this way/i)).toBeInTheDocument();
  });

  it('disables a taken seat and says so', () => {
    setup();
    const seat = screen.getByRole('button', { name: 'Seat F2, taken' });
    expect(seat).toBeDisabled();
  });

  it('calls onToggle with the seat that was clicked', async () => {
    const { onToggle } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Seat F3' }));
    expect(onToggle).toHaveBeenCalledWith('F3');
  });

  it('marks chosen seats as pressed', () => {
    setup({ selected: ['F4'] });
    expect(screen.getByRole('button', { name: 'Seat F4' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Seat F5' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('stops offering more seats once the number of tickets is reached', () => {
    setup({ selected: ['F4', 'F5'], max: 2 });
    expect(screen.getByRole('button', { name: 'Seat F6' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Seat F4' })).toBeEnabled();
  });
});
