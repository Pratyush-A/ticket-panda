import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

interface DialogProps {
  title: string;
  onClose: () => void;
  /** A wider panel, for long forms. */
  wide?: boolean;
  children: ReactNode;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A modal dialog: named for screen readers, focus moves in and is kept inside, Escape and the dimmed
 * area close it, and focus returns to the button that opened it. On phones it is a sheet that rises
 * from the bottom edge; on wider screens it settles in at the centre.
 */
export function Dialog({ title, onClose, wide = false, children }: DialogProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    headingRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      } else if (e.key === 'Tab' && panelRef.current) {
        const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (items.length === 0) return;
        const first = items[0]!;
        const last = items[items.length - 1]!;
        if (e.shiftKey && (document.activeElement === first || document.activeElement === headingRef.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, []);

  return (
    <div
      data-testid="dialog-backdrop"
      className="scrim fixed inset-0 z-50 flex items-end justify-center bg-ink/30 sm:items-center sm:p-6"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-card p-6 shadow-[0_-8px_32px_rgb(22_25_21/0.14)] sm:max-w-md sm:rounded-2xl sm:shadow-[0_16px_48px_rgb(22_25_21/0.18)]"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 id={titleId} ref={headingRef} tabIndex={-1} className="text-xl font-semibold outline-none">
            {title}
          </h2>
          <button type="button" onClick={onClose} className="btn-quiet -mr-3 -mt-2 w-11 px-0" aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
