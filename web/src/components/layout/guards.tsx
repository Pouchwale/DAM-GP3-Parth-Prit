import type { Action } from '@dam/shared';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { PageBody } from './page-band';
import { EmptyState } from '@/components/ui/states';
import { useAuth } from '@/lib/auth';

/** Sends signed-out people (or an expired session) to the login page, then back. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`} replace />;
  }
  return <>{children}</>;
}

/** Hides a screen the role cannot use. The API refuses these calls anyway (403). */
export function RequireRole({ action, children }: { action: Action; children: ReactNode }) {
  const { can } = useAuth();
  if (!can(action)) {
    return (
      <PageBody>
        <EmptyState title="Not for your role">
          Your account cannot open this screen. Ask the superadmin if you need access.
        </EmptyState>
      </PageBody>
    );
  }
  return <>{children}</>;
}
