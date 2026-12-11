import { ApiError } from '@dam/shared';
import { AlertTriangle, Inbox, Loader2, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './button';

export function Spinner({ label = 'Loading', className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn('flex items-center gap-3 py-8 text-sm font-bold text-fg2', className)}>
      <Loader2 className="size-5 animate-spin text-ink" aria-hidden />
      {label}…
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-md border-2 border-ink/10 bg-yellow-tint/60', className)} />;
}

export function EmptyState({ title, children, action, className }: { title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-start gap-3 rounded-md border-2 border-dashed border-ink bg-white p-6', className)}>
      <Inbox className="size-8" aria-hidden />
      <h3 className="text-2xl">{title}</h3>
      {children ? <div className="text-base font-semibold text-fg2">{children}</div> : null}
      {action}
    </div>
  );
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Something went wrong.';
}

/** Error panel with Retry. A network error (server off, no WiFi) gets its own wording. */
export function ErrorState({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  const network = error instanceof ApiError && error.isNetwork;
  const Icon = network ? WifiOff : AlertTriangle;
  return (
    <div role="alert" className={cn('flex flex-col items-start gap-3 rounded-md border-2 border-ink bg-white p-5 shadow-pop', className)}>
      <div className="flex items-center gap-2.5">
        <Icon className="size-6" aria-hidden />
        <h3 className="text-2xl">{network ? 'Server not reachable' : 'Could not load this'}</h3>
      </div>
      <p className="m-0 text-base font-semibold">{errorMessage(error)}</p>
      {onRetry ? (
        <Button size="sm" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

/** Renders loading / error / content for one TanStack query. */
export function QueryBoundary<T>({
  query,
  loading,
  children,
}: {
  query: { data: T | undefined; error: unknown; isPending: boolean; refetch: () => unknown };
  loading?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  if (query.isPending) return <>{loading ?? <Spinner />}</>;
  if (query.error || query.data === undefined) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return <>{children(query.data)}</>;
}
