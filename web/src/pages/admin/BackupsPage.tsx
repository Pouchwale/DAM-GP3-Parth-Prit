import { formatBytes, formatDateTime, qk, type BackupRun, type BackupsResponse } from '@dam/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Database } from 'lucide-react';
import { useMemo } from 'react';
import { AdminBody, AdminHeader } from '@/components/layout/admin-layout';
import { Button } from '@/components/ui/button';
import { Card, Eyebrow } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Pill } from '@/components/ui/pill';
import { EmptyState, QueryBoundary, Skeleton } from '@/components/ui/states';
import { api } from '@/lib/api';
import { useNotify } from './admin-kit';

function newestFirst(history: BackupRun[]) {
  return [...history].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}

function OkPill({ ok }: { ok: boolean }) {
  return ok ? <Pill tone="white">OK</Pill> : <Pill tone="pink">Failed</Pill>;
}

export function BackupsPage() {
  const qc = useQueryClient();
  const notify = useNotify();
  const backups = useQuery({
    queryKey: qk.admin.backups,
    queryFn: () => api.admin.backups.get(),
    refetchInterval: (q) => (q.state.data?.running ? 3000 : false),
  });
  const run = useMutation({
    mutationFn: () => api.admin.backups.run(),
    onSuccess: () => {
      notify.ok('Backup started. This page updates when it finishes.');
      qc.setQueryData<BackupsResponse>(qk.admin.backups, (old) => (old ? { ...old, running: true } : old));
      void qc.invalidateQueries({ queryKey: qk.admin.backups });
      void qc.invalidateQueries({ queryKey: qk.stats });
    },
    onError: notify.fail,
  });
  const running = backups.data?.running ?? false;

  return (
    <AdminBody>
      <AdminHeader
        section="Backups"
        title="Copies kept safe"
        intro="The database and every original are copied nightly to the second drive and weekly to the external drive kept outside the server room."
        actions={
          <Button variant="primary" size="lg" loading={run.isPending || running} disabled={!backups.data} onClick={() => run.mutate()}>
            <Database className="size-4" aria-hidden />
            {running ? 'Backup running' : 'Run backup now'}
          </Button>
        }
      />
      <QueryBoundary
        query={backups}
        loading={
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Skeleton className="h-52" />
            <Skeleton className="h-52" />
          </div>
        }
      >
        {(data) => <BackupsBody data={data} />}
      </QueryBoundary>
    </AdminBody>
  );
}

function BackupsBody({ data }: { data: BackupsResponse }) {
  const history = useMemo(() => newestFirst(data.history), [data.history]);
  const last = history[0];

  const columns = useMemo<Column<BackupRun>[]>(
    () => [
      { id: 'at', header: 'When', width: '20%', rowHeader: true, cell: (r) => formatDateTime(r.at) },
      { id: 'result', header: 'Result', width: '12%', cell: (r) => <OkPill ok={r.ok} /> },
      { id: 'size', header: 'Size', width: '12%', align: 'right', cell: (r) => formatBytes(r.size_bytes) },
      { id: 'target', header: 'Target', width: '22%', mono: true, cell: (r) => <span className="break-all">{r.target}</span> },
      { id: 'msg', header: 'Message', width: '34%', cell: (r) => <span className="break-words">{r.message ?? '—'}</span> },
    ],
    [],
  );

  return (
    <>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card surface={last && !last.ok ? 'white' : 'yellow'} shadow={last && !last.ok ? 'pink' : 'ink'} className="flex flex-col gap-3">
          <Eyebrow className="text-ink">Last backup{data.running ? ' · a new one is running' : ''}</Eyebrow>
          {last ? (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-display text-[32px] leading-[0.92] font-black sm:text-[40px]">{formatDateTime(last.at)}</span>
                <OkPill ok={last.ok} />
              </div>
              <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm font-semibold">
                <dt className="text-xs font-extrabold caps">Size</dt>
                <dd className="m-0">{formatBytes(last.size_bytes)}</dd>
                <dt className="text-xs font-extrabold caps">Target</dt>
                <dd className="m-0 font-mono break-all">{last.target}</dd>
                {last.message ? (
                  <>
                    <dt className="text-xs font-extrabold caps">Message</dt>
                    <dd className="m-0 break-words">{last.message}</dd>
                  </>
                ) : null}
              </dl>
            </>
          ) : (
            <span className="font-display text-[32px] leading-[0.92] font-black">No backup yet</span>
          )}
        </Card>
        <Card shadow="blue" className="flex flex-col gap-3">
          <Eyebrow className="text-blue-shade">Schedule</Eyebrow>
          <span className="text-[19px] font-bold">{data.schedule}</span>
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm font-semibold">
            <dt className="text-xs font-extrabold caps">Target</dt>
            <dd className="m-0 font-mono break-all">{data.target}</dd>
          </dl>
          <p className="m-0 text-sm font-semibold text-fg2">
            The target is set in the server&apos;s .env file. Test a restore once a quarter.
          </p>
        </Card>
      </div>

      <section className="flex flex-col gap-3" aria-labelledby="backup-history">
        <h2 id="backup-history" className="text-[28px] sm:text-[32px]">
          History
        </h2>
        <DataTable
          rows={history}
          columns={columns}
          rowKey={(r) => r.at}
          caption="Backup history"
          minWidth={760}
          empty={<EmptyState title="No backups yet">Run the first backup now, then check it appears here.</EmptyState>}
        />
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="restore-steps">
        <h2 id="restore-steps" className="text-[28px] sm:text-[32px]">
          How to restore
        </h2>
        {data.restore_steps.length === 0 ? (
          <EmptyState title="No restore steps">The server did not send restore instructions.</EmptyState>
        ) : (
          <Card shadow="inkSm" className="max-w-3xl">
            <ol className="m-0 flex list-decimal flex-col gap-3 pl-6 text-base leading-[1.45] font-semibold marker:font-extrabold">
              {data.restore_steps.map((step, i) => (
                // Steps are plain text and may repeat, so the position is part of the key.
                <li key={`${i}-${step}`} className="pl-1">
                  {step}
                </li>
              ))}
            </ol>
          </Card>
        )}
      </section>
    </>
  );
}
