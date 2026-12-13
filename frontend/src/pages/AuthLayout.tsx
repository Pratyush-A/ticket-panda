import type { ReactNode } from 'react';
import { Panda } from '../ui/Panda';

/** The branded page around the login, sign-up and staff forms. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="login-scene flex min-h-dvh flex-col text-ink sm:items-center sm:px-6 sm:pt-[clamp(24px,8vh,96px)]">
      <div className="mx-auto flex w-full max-w-md flex-col pb-40 sm:pb-0">
        <div className="flex items-center gap-3 px-6 pb-8 pt-10 sm:px-0">
          <Panda size={64} />
          <div>
            <p className="text-lg font-semibold">TicketPanda</p>
            <p>Gigs, plays, sports and more near you.</p>
          </div>
        </div>
        <div className="mx-4 rounded-2xl bg-card px-6 pb-8 pt-7 ring-1 ring-ink/10 sm:mx-0">{children}</div>
      </div>
    </main>
  );
}
