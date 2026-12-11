import { NavLink, Outlet } from 'react-router';
import { cn } from '@/lib/cn';

export const ADMIN_SECTIONS = [
  { to: 'users', label: 'Users' },
  { to: 'storage', label: 'Storage' },
  { to: 'models', label: 'Models' },
  { to: 'queue', label: 'Queue' },
  { to: 'templates', label: 'Templates' },
  { to: 'parties', label: 'Parties' },
  { to: 'accuracy', label: 'Accuracy' },
  { to: 'audit', label: 'Audit log' },
  { to: 'backups', label: 'Backups' },
  { to: 'downloads', label: 'Downloads · APK' },
] as const;

/** Superadmin frame from WebAdminStorage.html: side menu on desktop, scrolling chips on phones. */
export function AdminLayout() {
  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <nav
        aria-label="Admin sections"
        className="flex gap-2 overflow-x-auto border-b-3 border-ink bg-white px-4 py-3 text-sm font-extrabold caps lg:w-64 lg:shrink-0 lg:flex-col lg:gap-0 lg:overflow-visible lg:border-r-3 lg:border-b-0 lg:px-0 lg:py-6"
      >
        {ADMIN_SECTIONS.map((s) => (
          <NavLink
            key={s.to}
            to={s.to}
            className={({ isActive }) =>
              cn(
                'shrink-0 whitespace-nowrap no-underline',
                'rounded-pill border-2 border-ink px-4 py-2 lg:rounded-none lg:border-x-0 lg:px-6 lg:py-3',
                isActive ? 'bg-yellow lg:border-y-2' : 'bg-white lg:border-y-0 lg:border-transparent hover:bg-yellow-tint',
              )
            }
          >
            {s.label}
          </NavLink>
        ))}
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">
        <Outlet />
      </div>
    </div>
  );
}

/** Heading block of an admin page (eyebrow, big title, intro line, actions on the right). */
export function AdminHeader({
  section,
  title,
  intro,
  actions,
}: {
  section: string;
  title: string;
  intro?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end gap-4">
      <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-2">
        <p className="m-0 text-sm font-extrabold caps text-pink-shade">Admin · {section}</p>
        <h1 className="text-4xl sm:text-5xl">{title}</h1>
        {intro ? <p className="m-0 max-w-2xl text-base leading-[1.45] font-medium">{intro}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
    </div>
  );
}

export function AdminBody({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-7 px-4 py-8 sm:px-8 lg:px-12">{children}</div>;
}
