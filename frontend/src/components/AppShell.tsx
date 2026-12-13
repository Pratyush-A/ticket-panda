import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../ui/Button';
import { Icon, type IconName } from '../ui/Icon';
import { Panda } from '../ui/Panda';

interface Tab {
  to: string;
  label: string;
  icon: IconName;
}

/**
 * The frame around every logged-in screen: brand, navigation, log out.
 * Laptops get a top bar with a pine underline on the current tab; phones get a tab bar fixed to the
 * bottom edge. It is one nav, laid out two ways, and header and tab bar share one translucent material.
 */
export function AppShell() {
  const { user, logout } = useAuth();
  // An admin does not book tickets, so they get the bookings of their events instead of "My bookings".
  const admin = user?.role === 'ADMIN';
  const tabs: Tab[] = admin
    ? [
        { to: '/', label: 'Events', icon: 'search' },
        { to: '/admin/bookings', label: 'Bookings', icon: 'ticket' },
        { to: '/admin', label: 'Admin', icon: 'settings' },
      ]
    : [
        { to: '/', label: 'Events', icon: 'search' },
        { to: '/bookings', label: 'My bookings', icon: 'ticket' },
      ];

  return (
    <div className="min-h-dvh pb-24 sm:pb-10">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-xl focus:bg-card focus:px-4 focus:py-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-line">
        <div className="chrome absolute inset-0 -z-10" aria-hidden="true" />
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="flex min-h-11 items-center gap-2.5 text-lg font-semibold" aria-label="TicketPanda home">
            <Panda size={34} />
            <span>TicketPanda</span>
          </Link>
          <nav
            aria-label="Main"
            className="max-sm:chrome max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-30 max-sm:border-t max-sm:border-line max-sm:pb-[env(safe-area-inset-bottom)] sm:ml-auto"
          >
            <ul className="flex max-sm:justify-around sm:items-center sm:gap-1">
              {tabs.map((t) => (
                <li key={t.to} className="max-sm:flex-1">
                  <NavLink
                    to={t.to}
                    end={t.to === '/' || t.to === '/admin'}
                    className={({ isActive }) =>
                      `relative flex items-center font-medium max-sm:min-h-16 max-sm:flex-col max-sm:justify-center max-sm:gap-1 max-sm:text-sm sm:inline-flex sm:min-h-11 sm:border-b-2 sm:px-3 ${
                        isActive ? 'text-ink sm:border-pine' : 'text-muted hover:text-ink sm:border-transparent sm:text-ink-2'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && <span className="absolute inset-x-5 top-0 h-[3px] rounded-b bg-pine sm:hidden" aria-hidden="true" />}
                        <Icon name={t.icon} size={22} className="sm:hidden" />
                        {t.label}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <Button variant="quiet" onClick={logout} className="-mr-3">
            <Icon name="logout" size={20} className="sm:hidden" />
            Log out
          </Button>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 pt-5 sm:px-6 sm:pt-8">
        <Outlet />
      </main>
    </div>
  );
}
