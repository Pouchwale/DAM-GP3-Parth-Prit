import { formatBytes, formatCount, formatDateTime, LIVE_STATUSES, qk, type Stats } from '@dam/shared';
import { useQuery } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { DocumentsTable } from '@/components/document/documents-table';
import { PageBand, PageBody, SectionTitle } from '@/components/layout/page-band';
import { SearchBox } from '@/components/search/search-box';
import { Button } from '@/components/ui/button';
import { Card, cardVariants, Eyebrow } from '@/components/ui/card';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';

const RECENT = { sort: 'uploaded', page_size: 8 } as const;

function StatCard({ label, value, note, href, highlight }: { label: string; value: string; note: string; href?: string; highlight?: boolean }) {
  const body = (
    <>
      <Eyebrow className={highlight ? 'text-ink' : undefined}>{label}</Eyebrow>
      <span className="font-display text-5xl leading-[0.92] font-black">{value}</span>
      <span className={cn('text-sm', highlight ? 'font-bold' : 'font-semibold text-fg2')}>{note}</span>
    </>
  );
  const cls = 'flex flex-col gap-1.5';
  return href ? (
    <Link to={href} className={cn(cardVariants({ surface: 'yellow', shadow: 'pink' }), cls, 'press no-underline hover:text-ink')}>
      {body}
    </Link>
  ) : (
    <Card className={cls}>{body}</Card>
  );
}

function StatCards({ stats, canReview }: { stats: Stats; canReview: boolean }) {
  const drive = stats.storage?.root_path.slice(0, 2) ?? '';
  return (
    <section aria-label="Totals" className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Documents stored"
        value={formatCount(stats.documents_total)}
        note={`${formatCount(stats.invoices_total)} invoices · ${formatCount(stats.challans_total)} challans`}
      />
      <StatCard
        label="Needs review"
        value={formatCount(stats.needs_review)}
        note={canReview ? 'Open the review queue' : 'Waiting for the accounts team'}
        href={canReview ? '/review' : undefined}
        highlight
      />
      <StatCard
        label="Processing now"
        value={formatCount(stats.processing)}
        note={stats.queued ? `${formatCount(stats.queued)} more in the queue` : 'Queue is empty'}
      />
      <StatCard
        label={stats.storage ? `Free space on ${drive}` : 'Free space'}
        value={stats.storage ? formatBytes(stats.storage.free_bytes) : '—'}
        note={stats.last_backup_at ? `Last backup ${formatDateTime(stats.last_backup_at)}` : 'No backup recorded yet'}
      />
    </section>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const stats = useQuery({ queryKey: qk.stats, queryFn: api.stats, refetchInterval: 30_000 });
  const recent = useQuery({
    queryKey: qk.search(RECENT),
    queryFn: ({ signal }) => api.search(RECENT, signal),
    refetchInterval: (q) => (q.state.data?.items.some((d) => LIVE_STATUSES.has(d.status)) ? 5_000 : 30_000),
  });

  const go = (q: string) => navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  // "Try" chips come from real recent documents, so they always find something.
  const tries = Array.from(
    new Set((recent.data?.items ?? []).flatMap((d) => [d.party_name, d.number]).filter((x): x is string => !!x)),
  ).slice(0, 4);

  return (
    <>
      <PageBand tone="pink" size="hero" eyebrow="Sales invoices · Purchase invoices · Delivery challans" title={<>Find any invoice<br />in one second</>}>
        <SearchBox onSearch={go} />
        {tries.length ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[19px] font-bold text-white">Try:</span>
            {tries.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => go(t)}
                className="press cursor-pointer rounded-pill border-2 border-ink bg-yellow px-3.5 py-2 text-xs font-extrabold caps hover:bg-yellow-shade"
              >
                {t}
              </button>
            ))}
          </div>
        ) : null}
      </PageBand>
      <PageBody>
        {stats.isPending ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-32" />
            ))}
          </div>
        ) : stats.error || !stats.data ? (
          <ErrorState error={stats.error} onRetry={() => void stats.refetch()} />
        ) : (
          <StatCards stats={stats.data} canReview={can('review')} />
        )}

        <section className="flex flex-col gap-4">
          <SectionTitle
            action={
              can('upload') ? (
                <Button asChild variant="primary">
                  <Link to="/upload">
                    <Upload className="size-4" aria-hidden />
                    Upload documents
                  </Link>
                </Button>
              ) : null
            }
          >
            Recent uploads
          </SectionTitle>
          {recent.isPending ? (
            <Skeleton className="h-64" />
          ) : recent.error || !recent.data ? (
            <ErrorState error={recent.error} onRetry={() => void recent.refetch()} />
          ) : (
            <DocumentsTable
              rows={recent.data.items}
              caption="Recent uploads"
              empty={
                <EmptyState title="Nothing uploaded yet">
                  {can('upload') ? 'Upload the first invoice or challan to see it here.' : 'Documents appear here once the accounts team uploads them.'}
                </EmptyState>
              }
            />
          )}
        </section>
      </PageBody>
    </>
  );
}
