import type { ReactNode } from 'react';
import { Panda, type PandaMood } from './Panda';

/** `heading` makes the title the page's h1 when the empty state is the whole page. */
export function EmptyState({ title, children, mood = 'sleep', heading = false }: { title: string; children?: ReactNode; mood?: PandaMood; heading?: boolean }) {
  const Title = heading ? 'h1' : 'p';
  return (
    <div className="flex flex-col items-center rounded-2xl bg-card px-6 py-10 text-center ring-1 ring-line">
      <Panda size={88} mood={mood} />
      <Title className="mt-4 text-lg font-semibold">{title}</Title>
      {children && <div className="mt-2 max-w-sm text-ink-2">{children}</div>}
    </div>
  );
}
