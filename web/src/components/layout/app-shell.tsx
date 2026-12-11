import { ROLE_LABEL, formatBytes, qk } from '@dam/shared';
import { useQuery } from '@tanstack/react-query';
import { LogOut, Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import logoPink from '@/assets/pouchwale-logo-pink.png';
import logoWhite from '@/assets/pouchwale-logo-white.png';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';

function useNavItems() {
  const { can } = useAuth();
  const review = useQuery({ queryKey: qk.review, queryFn: api.review, enabled: can('review'), refetchInterval: 30_000 });
  const count = review.data?.total;
  return [
    { to: '/', label: 'Home', end: true, show: true },
    { to: '/upload', label: 'Upload', show: can('upload') },
    { to: '/review', label: count ? `Review · ${count}` : 'Review', show: can('review') },
    { to: '/search', label: 'Search', show: true },
    { to: '/admin', label: 'Admin', show: can('admin') },
  ].filter((i) => i.show);
}

/** Warns the superadmin when the writable drive has under 10% free (SPEC "Storage"). */
function LowDiskBanner() {
  const { can } = useAuth();
  const stats = useQuery({ queryKey: qk.stats, queryFn: api.stats, enabled: can('admin'), refetchInterval: 60_000 });
  const st = stats.data?.storage;
  if (!st || st.total_bytes <= 0 || st.free_bytes / st.total_bytes >= 0.1) return null;
  return (
    <div role="alert" className="border-b-3 border-ink bg-orange px-4 py-3 text-[19px] font-bold text-white sm:px-8 lg:px-12">
      Low disk space: {formatBytes(st.free_bytes)} free on {st.name} ({st.root_path}). Add a storage location or
      migrate files soon. <Link to="/admin/storage" className="text-white underline">Open storage</Link>
    </div>
  );
}

export function AppShell() {
  const { user, logout, can } = useAuth();
  const items = useNavItems();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const meta = useQuery({ queryKey: qk.meta, queryFn: api.meta, staleTime: 10 * 60_000 });

  useEffect(() => setMenuOpen(false), [location.pathname]);

  const navLink = ({ isActive }: { isActive: boolean }) =>
    cn('no-underline pb-0.5 border-b-3', isActive ? 'border-ink' : 'border-transparent hover:text-pink-shade');

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-pill focus:border-2 focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      <header className="border-b-3 border-ink bg-yellow px-4 sm:px-8 lg:px-12">
        <div className="flex min-h-[76px] flex-wrap items-center gap-4 lg:gap-8">
          <Link to="/" className="flex items-center" aria-label="Invoice DAM home">
            <img src={logoPink} alt="PouchWale" className="h-8 w-auto sm:h-9" />
          </Link>
          <span
            className={cn(
              'rounded-pill border-2 border-ink px-3 py-1.5 text-xs font-extrabold caps',
              can('admin') ? 'bg-pink text-white' : 'bg-white',
            )}
          >
            {can('admin') ? 'Superadmin' : 'Invoice DAM'}
          </span>
          <nav aria-label="Main" className="ml-auto hidden flex-wrap gap-6 text-sm font-extrabold caps md:flex">
            {items.map((i) => (
              <NavLink key={i.to} to={i.to} end={i.end} className={navLink}>
                {i.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <span className="hidden rounded-pill border-2 border-ink bg-white px-3.5 py-2 text-sm font-bold sm:inline">
              {user?.display_name} · {user ? ROLE_LABEL[user.role] : ''}
            </span>
            <Button size="icon" aria-label="Sign out" title="Sign out" onClick={() => void logout()}>
              <LogOut className="size-5" aria-hidden />
            </Button>
            <Button
              size="icon"
              className="md:hidden"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
            </Button>
          </div>
        </div>
        {menuOpen ? (
          <nav id="mobile-nav" aria-label="Main" className="flex flex-col gap-1 pb-4 text-sm font-extrabold caps md:hidden">
            <span className="px-1 pb-2 text-sm font-bold normal-case tracking-normal">
              {user?.display_name} · {user ? ROLE_LABEL[user.role] : ''}
            </span>
            {items.map((i) => (
              <NavLink
                key={i.to}
                to={i.to}
                end={i.end}
                className={({ isActive }) =>
                  cn('rounded-md border-2 border-ink px-4 py-3 no-underline', isActive ? 'bg-white' : 'bg-yellow hover:bg-yellow-tint')
                }
              >
                {i.label}
              </NavLink>
            ))}
          </nav>
        ) : null}
      </header>
      <LowDiskBanner />
      <main id="main" className="flex flex-1 flex-col">
        <Outlet />
      </main>
      <footer className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t-3 border-ink bg-pink px-4 py-5 sm:px-8 lg:px-12">
        <img src={logoWhite} alt="PouchWale" className="h-7 w-auto" />
        <span className="text-[19px] font-bold text-white">
          {meta.data ? `${meta.data.organisation} · Offline server ${meta.data.server_public_url.replace(/^https?:\/\//, '')}` : 'Offline server'}
        </span>
        <span className="ml-auto text-[19px] font-bold text-yellow">
          Accounts DAM {meta.data ? `v${meta.data.server_version}` : ''}
        </span>
      </footer>
    </div>
  );
}
