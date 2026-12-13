import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button } from './Button';
import { Field } from './Field';

describe('Field', () => {
  it('ties the label to the input so it can be clicked and read aloud', () => {
    render(<Field label="Email" name="email" />);
    expect(screen.getByLabelText('Email')).toBeInstanceOf(HTMLInputElement);
  });

  it('shows an error next to the input and marks the input invalid', () => {
    render(<Field label="Email" name="email" error="Enter a valid email" />);
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter a valid email');
  });
});

describe('Button', () => {
  it('is a real button that is at least 44px tall', () => {
    render(<Button>Book</Button>);
    const button = screen.getByRole('button', { name: 'Book' });
    expect(button).toHaveClass('min-h-11');
    expect(button).toHaveAttribute('type', 'button');
  });

  it('shows a busy label and cannot be pressed again while busy', () => {
    render(<Button busy busyLabel="Booking…">Book</Button>);
    const button = screen.getByRole('button', { name: 'Booking…' });
    expect(button).toBeDisabled();
  });
});
