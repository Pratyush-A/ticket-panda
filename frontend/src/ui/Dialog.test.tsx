import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Dialog } from './Dialog';

describe('Dialog', () => {
  it('is a named modal dialog and moves focus into itself', () => {
    render(<Dialog title="Cancel booking?" onClose={() => undefined}><button>Yes</button></Dialog>);
    const dialog = screen.getByRole('dialog', { name: 'Cancel booking?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  it('closes on Escape and when the dimmed area is clicked', async () => {
    const onClose = vi.fn();
    render(<Dialog title="T" onClose={onClose}><p>Body</p></Dialog>);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByTestId('dialog-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('gives focus back to where it was when it closes', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const { unmount } = render(<Dialog title="T" onClose={() => undefined}><button>Inner</button></Dialog>);
    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});
