import {
  buildChanges,
  decide,
  DOC_TYPE_LABEL,
  fieldLabel,
  initialDraft,
  isDecideError,
  needsPerson,
  progress,
  qk,
  sortForReview,
  typeValue,
  undo,
  type DocumentDetail,
  type FieldRead,
  type ReviewDraft,
} from '@dam/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Crosshair } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { FlagCounts, StatusBadge } from '@/components/document/badges';
import { DownloadOriginalButton, FullTextButton, ReprocessButton } from '@/components/document/document-actions';
import { docTitle } from '@/components/document/doc-title';
import { DocumentViewer, type DocumentViewerHandle } from '@/components/document/document-viewer';
import { FieldList } from '@/components/document/field-list';
import { FieldReviewCard } from '@/components/document/field-review-card';
import { PageBand, PageBody } from '@/components/layout/page-band';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState, errorMessage, Skeleton } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { api } from '@/lib/api';

function ReviewForm({ doc, position, nextId }: { doc: DocumentDetail; position: { index: number; total: number } | null; nextId: number | null }) {
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const viewer = useRef<DocumentViewerHandle>(null);
  const reads = useMemo(() => sortForReview(doc.field_reads, doc.doc_type), [doc]);
  const open = reads.filter(needsPerson);
  const settled = reads.filter((r) => !needsPerson(r));
  const [draft, setDraft] = useState<ReviewDraft>(() => initialDraft(doc.field_reads));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [focused, setFocused] = useState<FieldRead | null>(open[0] ?? null);
  const p = progress(doc.field_reads, draft);

  const counts = {
    green: reads.filter((r) => r.flag === 'green').length,
    yellow: reads.filter((r) => r.flag === 'yellow').length,
    red: reads.filter((r) => r.flag === 'red').length,
  };

  const goNext = useCallback(() => navigate(nextId ? `/review/${nextId}` : '/review'), [navigate, nextId]);

  const save = useMutation({
    mutationFn: (complete: boolean) => api.documents.patchFields(doc.id, { changes: buildChanges(doc.field_reads, draft), complete }),
    onSuccess: (updated, complete) => {
      queryClient.setQueryData(qk.document(doc.id), updated);
      void queryClient.invalidateQueries({ queryKey: qk.review });
      void queryClient.invalidateQueries({ queryKey: qk.stats });
      void queryClient.invalidateQueries({ queryKey: qk.searchAll });
      if (complete) {
        toast(`${docTitle(doc)} marked complete.`);
        goNext();
      } else {
        toast('Progress saved.');
      }
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  const complete = useCallback(() => {
    if (!p.canComplete || save.isPending) return;
    save.mutate(true);
  }, [p.canComplete, save]);

  // Ctrl+Enter completes from anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        complete();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [complete]);

  const zoomTo = (r: FieldRead) => {
    setFocused(r);
    if (r.box) viewer.current?.zoomToBox(r.box, r.page);
  };

  const onDecide = (r: FieldRead, input?: string) => {
    const next = decide(draft, r, input);
    if (isDecideError(next)) {
      const message = next.error;
      setErrors((e) => ({ ...e, [r.field]: message }));
      return;
    }
    setErrors((e) => {
      const rest = { ...e };
      delete rest[r.field];
      return rest;
    });
    setDraft(next);
    // Move to the next open field so the keyboard flow is type, Enter, type, Enter.
    const i = open.findIndex((o) => o.field === r.field);
    const after = open.slice(i + 1).find((o) => (next[o.field]?.decision ?? 'pending') === 'pending');
    if (after) {
      setFocused(after);
      requestAnimationFrame(() => document.getElementById(`f-${after.field}`)?.focus());
    }
  };

  const blocking = [...p.pendingRed, ...p.pendingYellow].map((f) => fieldLabel(f, doc.doc_type));

  return (
    <>
      <PageBand
        tone="orange"
        size="compact"
        eyebrow={`${position ? `Review ${position.index} of ${position.total} · ` : ''}${DOC_TYPE_LABEL[doc.doc_type]} · uploaded by ${doc.uploaded_by}`}
        title={docTitle(doc)}
        aside={<FlagCounts {...counts} />}
      />
      <PageBody>
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
            <DocumentViewer ref={viewer} imagePath={doc.image_url} pages={doc.pages} alt={`Scan of ${docTitle(doc)}`} />
            <div className="flex flex-wrap gap-2.5">
              <Button size="sm" disabled={!focused?.box} onClick={() => focused && zoomTo(focused)}>
                <Crosshair className="size-4" aria-hidden />
                Zoom to field
              </Button>
              <FullTextButton doc={doc} />
              <ReprocessButton doc={doc} onQueued={() => navigate(`/documents/${doc.id}`)} />
              <DownloadOriginalButton doc={doc} />
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            {open.length ? (
              <section className="flex flex-col gap-4" aria-labelledby="check-first">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 id="check-first" className="text-[28px]">Check these first</h2>
                  <span className="ml-auto text-sm font-extrabold caps" aria-live="polite">
                    {p.done} of {p.total} done
                  </span>
                </div>
                {open.map((r) => (
                  <div key={r.field} onFocusCapture={() => setFocused(r)}>
                    <FieldReviewCard
                      read={r}
                      docId={doc.id}
                      docType={doc.doc_type}
                      draft={draft[r.field] ?? { input: '', decision: 'pending' }}
                      error={errors[r.field]}
                      onType={(input) => setDraft((d) => typeValue(d, r, input))}
                      onDecide={(input) => onDecide(r, input)}
                      onUndo={() => setDraft((d) => undo(d, r))}
                      onZoom={r.box ? () => zoomTo(r) : undefined}
                    />
                  </div>
                ))}
              </section>
            ) : (
              <Card surface="yellow" shadow="inkSm">
                <p className="m-0 text-base font-bold">No field needs a check. Mark the document complete when you have glanced over it.</p>
              </Card>
            )}

            <section className="flex flex-col gap-3" aria-labelledby="auto-accepted">
              <h2 id="auto-accepted" className="text-2xl">Green · auto-accepted</h2>
              <FieldList fields={doc.fields} docType={doc.doc_type} only={settled.map((r) => r.field)} />
            </section>

            <div className="flex flex-col gap-3 border-t-3 border-ink pt-5">
              <div className="flex flex-wrap gap-3">
                <Button variant="primary" size="lg" disabled={!p.canComplete} loading={save.isPending && save.variables === true} onClick={complete}>
                  Mark complete and next
                  <ArrowRight className="size-4" aria-hidden />
                </Button>
                <Button size="lg" onClick={goNext}>
                  Skip for now
                </Button>
                {p.done > 0 && !p.canComplete ? (
                  <Button size="lg" variant="ghost" loading={save.isPending && save.variables === false} onClick={() => save.mutate(false)}>
                    Save progress
                  </Button>
                ) : null}
              </div>
              {p.canComplete ? (
                <p className="m-0 text-sm font-semibold text-fg2">Ctrl + Enter marks complete. Enter in a field confirms it.</p>
              ) : (
                <p className="m-0 text-sm font-bold">
                  Red fields must be fixed before completing. Still open: {blocking.join(', ')}.
                </p>
              )}
            </div>
          </div>
        </div>
      </PageBody>
    </>
  );
}

export function ReviewPage() {
  const id = Number(useParams().id);
  const doc = useQuery({
    queryKey: qk.document(id),
    queryFn: ({ signal }) => api.documents.get(id, signal),
    enabled: Number.isInteger(id) && id > 0,
    // Opened while still being read: refresh until the worker finishes.
    refetchInterval: (q) => (q.state.data?.status === 'queued' || q.state.data?.status === 'processing' ? 3_000 : false),
  });
  const queue = useQuery({ queryKey: qk.review, queryFn: api.review });

  const items = queue.data?.items ?? [];
  const at = items.findIndex((d) => d.id === id);
  const position = at >= 0 && queue.data ? { index: at + 1, total: queue.data.total } : null;
  const nextId = items.find((d, i) => d.id !== id && (at < 0 || i > at))?.id ?? items.find((d) => d.id !== id)?.id ?? null;

  if (doc.isPending) {
    return (
      <PageBody>
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <Skeleton className="aspect-[3/4]" />
          <Skeleton className="h-96" />
        </div>
      </PageBody>
    );
  }
  if (doc.error || !doc.data) {
    return (
      <PageBody>
        <ErrorState error={doc.error} onRetry={() => void doc.refetch()} />
      </PageBody>
    );
  }
  const d = doc.data;
  if (d.status !== 'needs_review') {
    return (
      <PageBody>
        <EmptyState
          title={d.status === 'complete' ? 'Already reviewed' : 'Not ready for review'}
          action={
            <div className="flex flex-wrap gap-3">
              <Button asChild variant="primary">
                <Link to={`/documents/${d.id}`}>Open document</Link>
              </Button>
              {nextId ? (
                <Button asChild>
                  <Link to={`/review/${nextId}`}>Next in queue</Link>
                </Button>
              ) : null}
            </div>
          }
        >
          <span className="flex flex-wrap items-center gap-2">
            This document is <StatusBadge status={d.status} size="sm" />
            {d.status === 'queued' || d.status === 'processing' ? 'This page refreshes when reading finishes.' : null}
          </span>
        </EmptyState>
      </PageBody>
    );
  }
  // key: a new document (or a re-read) starts a fresh draft.
  return <ReviewForm key={`${d.id}-${d.job_id}`} doc={d} position={position} nextId={nextId} />;
}
