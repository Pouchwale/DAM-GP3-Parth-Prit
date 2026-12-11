import { JOB_STATUSES, formatCount, formatDateTime, qk, type Job, type JobKind, type JobStatus } from '@dam/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpToLine, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { AdminBody, AdminHeader } from '@/components/layout/admin-layout';
import { Button } from '@/components/ui/button';
import { ChoicePills } from '@/components/ui/choice-pills';
import { DataTable, type Column } from '@/components/ui/data-table';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Pill, type PillProps } from '@/components/ui/pill';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { api } from '@/lib/api';
import { TableSkeleton, useNotify } from './admin-kit';

const STATUS_LABEL: Record<JobStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  done: 'Done',
  failed: 'Failed',
  cancelled: 'Cancelled',
};
const STATUS_TONE: Record<JobStatus, PillProps['tone']> = {
  queued: 'muted',
  running: 'orange',
  done: 'white',
  failed: 'pink',
  cancelled: 'muted',
};
const KIND_LABEL: Record<JobKind, string> = { ocr: 'OCR', migrate: 'Migrate', thumb: 'Thumbnail', link: 'Link' };

type Filter = JobStatus | 'all';
type Action = 'retry' | 'cancel' | 'prioritise';

export function QueuePage() {
  const [filter, setFilter] = useState<Filter>('all');
  const status = filter === 'all' ? undefined : filter;
  const queue = useQuery({
    queryKey: qk.admin.queue(status),
    queryFn: () => api.admin.queue.list(status),
    refetchInterval: 5000,
    placeholderData: keepPreviousData,
  });
  const counts = queue.data?.counts;
  const options = [
    { value: 'all' as Filter, label: 'All' },
    ...JOB_STATUSES.map((s) => ({
      value: s as Filter,
      label: counts ? `${STATUS_LABEL[s]} · ${formatCount(counts[s] ?? 0)}` : STATUS_LABEL[s],
    })),
  ];

  return (
    <AdminBody>
      <AdminHeader
        section="Queue"
        title="Jobs at work"
        intro="Every upload becomes an OCR job. Failed jobs keep their error text; retry them after fixing the cause. This list refreshes every 5 seconds."
      />
      <ChoicePills legend="Show jobs" options={options} value={filter} onChange={setFilter} />
      {queue.isPending ? (
        <TableSkeleton />
      ) : queue.error && !queue.data ? (
        <ErrorState error={queue.error} onRetry={() => void queue.refetch()} />
      ) : (
        <JobsTable rows={queue.data?.items ?? []} filter={filter} />
      )}
    </AdminBody>
  );
}

function JobsTable({ rows, filter }: { rows: Job[]; filter: Filter }) {
  const qc = useQueryClient();
  const notify = useNotify();
  const [confirmCancel, setConfirmCancel] = useState<Job | null>(null);
  const act = useMutation({
    mutationFn: ({ job, action }: { job: Job; action: Action }) =>
      action === 'retry'
        ? api.admin.queue.retry(job.id)
        : action === 'cancel'
          ? api.admin.queue.cancel(job.id)
          : api.admin.queue.prioritise(job.id),
    onSuccess: (_, { job, action }) => {
      const text: Record<Action, string> = {
        retry: `Job #${job.id} queued again.`,
        cancel: `Job #${job.id} cancelled.`,
        prioritise: `Job #${job.id} moved to the front of the queue.`,
      };
      notify.ok(text[action]);
      void qc.invalidateQueries({ queryKey: qk.admin.queueAll });
      if (job.document_id !== null) void qc.invalidateQueries({ queryKey: qk.document(job.document_id) });
      void qc.invalidateQueries({ queryKey: qk.stats });
      setConfirmCancel(null);
    },
    onError: notify.fail,
  });
  const busyId = act.isPending ? act.variables?.job.id : undefined;

  const columns = useMemo<Column<Job>[]>(
    () => [
      { id: 'id', header: 'Job', width: '7%', rowHeader: true, mono: true, cell: (j) => `#${j.id}` },
      {
        id: 'doc',
        header: 'Document',
        width: '10%',
        cell: (j) =>
          j.document_id !== null ? (
            <Link to={`/documents/${j.document_id}`} className="font-bold">
              #{j.document_id}
            </Link>
          ) : (
            '—'
          ),
      },
      { id: 'kind', header: 'Kind', width: '9%', cell: (j) => KIND_LABEL[j.kind] },
      {
        id: 'status',
        header: 'Status',
        width: '12%',
        cell: (j) => (
          <span className="flex flex-col items-start gap-1">
            <Pill tone={STATUS_TONE[j.status]}>{STATUS_LABEL[j.status]}</Pill>
            {j.status === 'running' && j.step ? <span className="text-xs font-bold text-fg2">{j.step}</span> : null}
            {j.status === 'queued' && j.priority > 0 ? <span className="text-xs font-bold text-fg2">Priority {j.priority}</span> : null}
          </span>
        ),
      },
      { id: 'attempts', header: 'Tries', width: '6%', align: 'right', cell: (j) => j.attempts },
      {
        id: 'times',
        header: 'Created · started · finished',
        width: '18%',
        cell: (j) => (
          <span className="flex flex-col text-xs font-bold">
            <span>{formatDateTime(j.created_at)}</span>
            <span className="text-fg2">{j.started_at ? formatDateTime(j.started_at) : 'Not started'}</span>
            <span className="text-fg2">{j.finished_at ? formatDateTime(j.finished_at) : 'Not finished'}</span>
          </span>
        ),
      },
      {
        id: 'error',
        header: 'Error',
        width: '24%',
        cell: (j) =>
          j.error ? (
            <span className="block max-w-[280px] min-w-[200px] font-mono text-xs leading-[1.45] whitespace-pre-wrap break-words">{j.error}</span>
          ) : (
            '—'
          ),
      },
      {
        id: 'actions',
        header: 'Actions',
        width: '14%',
        cell: (j) => {
          const busy = busyId === j.id;
          return (
            <div className="flex w-max flex-col items-start gap-2">
              {j.status === 'failed' || j.status === 'cancelled' ? (
                <Button size="sm" loading={busy} onClick={() => act.mutate({ job: j, action: 'retry' })} aria-label={`Retry job ${j.id}`}>
                  <RotateCcw className="size-3.5" aria-hidden />
                  Retry
                </Button>
              ) : null}
              {j.status === 'queued' ? (
                <Button
                  size="sm"
                  loading={busy}
                  onClick={() => act.mutate({ job: j, action: 'prioritise' })}
                  aria-label={`Move job ${j.id} to the front`}
                >
                  <ArrowUpToLine className="size-3.5" aria-hidden />
                  Prioritise
                </Button>
              ) : null}
              {j.status === 'queued' || j.status === 'running' ? (
                <Button size="sm" variant="ghost" onClick={() => setConfirmCancel(j)} aria-label={`Cancel job ${j.id}`}>
                  Cancel
                </Button>
              ) : null}
            </div>
          );
        },
      },
    ],
    [act, busyId],
  );

  return (
    <>
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(j) => j.id}
        caption="Jobs"
        minWidth={900}
        rowClassName={(j) => (j.status === 'failed' ? 'bg-yellow-tint/40' : undefined)}
        empty={
          <EmptyState title={filter === 'all' ? 'Queue is empty' : `No ${STATUS_LABEL[filter].toLowerCase()} jobs`}>
            New uploads appear here as soon as they arrive.
          </EmptyState>
        }
      />
      <ConfirmDialog
        open={confirmCancel !== null}
        onOpenChange={(o) => !o && setConfirmCancel(null)}
        title="Cancel this job?"
        body={
          confirmCancel
            ? `Job #${confirmCancel.id}${confirmCancel.document_id !== null ? ` for document #${confirmCancel.document_id}` : ''} stops${
                confirmCancel.status === 'running' ? ' after its current step' : ''
              }. You can retry it later.`
            : null
        }
        confirmLabel="Cancel job"
        danger
        loading={act.isPending}
        onConfirm={() => confirmCancel && act.mutate({ job: confirmCancel, action: 'cancel' })}
      />
    </>
  );
}
