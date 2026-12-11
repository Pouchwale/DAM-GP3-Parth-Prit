import { qk } from '@dam/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { DocumentsTable } from '@/components/document/documents-table';
import { PageBand, PageBody } from '@/components/layout/page-band';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';
import { api } from '@/lib/api';

export function ReviewQueuePage() {
  const review = useQuery({ queryKey: qk.review, queryFn: api.review, refetchInterval: 15_000 });
  const first = review.data?.items[0];
  return (
    <>
      <PageBand
        tone="orange"
        title="Review queue"
        lead="Documents with yellow or red fields. Check them against the page, then mark each one complete."
        aside={
          first ? (
            <Button asChild variant="sun" size="lg">
              <Link to={`/review/${first.id}`}>
                Start reviewing
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </Button>
          ) : null
        }
      />
      <PageBody>
        {review.isPending ? (
          <Skeleton className="h-96" />
        ) : review.error || !review.data ? (
          <ErrorState error={review.error} onRetry={() => void review.refetch()} />
        ) : (
          <>
            <p className="m-0 text-sm font-bold" aria-live="polite">
              {review.data.total === 1 ? '1 document waiting' : `${review.data.total.toLocaleString('en-IN')} documents waiting`}
              {review.data.total > review.data.items.length ? ` · showing the oldest ${review.data.items.length}` : ''}
            </p>
            <DocumentsTable
              rows={review.data.items}
              caption="Documents waiting for review"
              withThumbs
              empty={<EmptyState title="All caught up">Every document has been checked. New uploads with doubtful fields appear here.</EmptyState>}
            />
          </>
        )}
      </PageBody>
    </>
  );
}
