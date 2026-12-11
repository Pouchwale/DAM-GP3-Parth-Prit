/** Storage screen pieces: add/edit location dialog, migration card, health-check card. */
import { zodResolver } from '@hookform/resolvers/zod';
import {
  formatBytes,
  formatCount,
  formatDateTime,
  formatDuration,
  qk,
  storageInput,
  type HealthReport,
  type Migration,
  type MigrateRequest,
  type StorageLocation,
  type StorageResponse,
} from '@dam/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, Pause, Play } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Card, Eyebrow } from '@/components/ui/card';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { Pill } from '@/components/ui/pill';
import { ProgressBar } from '@/components/ui/progress';
import { EmptyState } from '@/components/ui/states';
import { api } from '@/lib/api';
import { ToggleField, driveOf, useNotify } from './admin-kit';

// ---------- add / edit location ----------

export function LocationDialog({ location, onClose }: { location: StorageLocation | null; onClose: () => void }) {
  const qc = useQueryClient();
  const notify = useNotify();
  const editing = location !== null;
  /** The saved row: the one being edited, or the one just created (so it can be tested). */
  const [saved, setSaved] = useState<StorageLocation | null>(location);
  const [active, setActive] = useState(location?.is_active ?? true);
  const form = useForm({
    resolver: zodResolver(storageInput),
    defaultValues: { name: location?.name ?? '', root_path: location?.root_path ?? '' },
  });
  const { errors } = form.formState;

  const save = useMutation({
    mutationFn: (values: { name: string; root_path: string }) =>
      location
        ? api.admin.storage.update(location.id, { ...values, is_active: active })
        : api.admin.storage.create(values),
    onSuccess: (row) => {
      void qc.invalidateQueries({ queryKey: qk.admin.storage });
      if (editing) {
        notify.ok(`${row.name} saved.`);
        onClose();
      } else {
        notify.ok(`${row.name} added. Test write access before using it.`);
        setSaved(row);
      }
    },
    onError: notify.fail,
  });

  const test = useMutation({
    mutationFn: (id: number) => api.admin.storage.testWrite(id),
    onError: notify.fail,
  });

  const justCreated = !editing && saved !== null;

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={editing ? 'Edit location' : justCreated ? 'Location added' : 'Add location'}
      description={
        justCreated
          ? 'Check that the server can write to this folder before you make it the writable location.'
          : 'A folder on a drive of the server. Documents keep their relative path, so changing the root moves nothing.'
      }
      footer={
        <>
          {saved ? (
            <Button loading={test.isPending} onClick={() => test.mutate(saved.id)}>
              Test write access
            </Button>
          ) : null}
          {justCreated ? (
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          ) : (
            <>
              <Button onClick={onClose}>Cancel</Button>
              <Button variant="primary" type="submit" form="location-form" loading={save.isPending}>
                {editing ? 'Save' : 'Add location'}
              </Button>
            </>
          )}
        </>
      }
    >
      {justCreated && saved ? (
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-base">
          <dt className="text-xs font-extrabold caps">Name</dt>
          <dd className="m-0 font-bold">{saved.name}</dd>
          <dt className="text-xs font-extrabold caps">Root path</dt>
          <dd className="m-0 font-mono font-bold break-all">{saved.root_path}</dd>
        </dl>
      ) : (
        <form
          id="location-form"
          className="flex flex-col gap-4"
          onSubmit={form.handleSubmit((v) => save.mutate(v))}
          noValidate
        >
          <Field label="Name" hint='For example "Data drive" or "Archive 2024"' error={errors.name?.message}>
            {(p) => <Input {...p} {...form.register('name')} />}
          </Field>
          <Field label="Root path" hint="A folder on the server, e.g. D:\Scans" error={errors.root_path?.message}>
            {(p) => <Input {...p} className="font-mono" spellCheck={false} {...form.register('root_path')} />}
          </Field>
          {editing ? (
            <ToggleField
              label="Active"
              checked={active}
              disabled={location.is_writable}
              onChange={setActive}
              hint={
                location.is_writable
                  ? 'The writable location stays active. Make another location writable first.'
                  : 'Files of an inactive location cannot be opened.'
              }
            />
          ) : null}
        </form>
      )}
      {test.data ? (
        <div
          role="status"
          className={
            test.data.ok
              ? 'flex items-start gap-3 rounded-md border-2 border-ink bg-yellow p-4 font-bold'
              : 'flex items-start gap-3 rounded-md border-2 border-ink bg-white p-4 font-bold shadow-pop'
          }
        >
          <Pill tone={test.data.ok ? 'white' : 'pink'}>{test.data.ok ? 'Write OK' : 'Write failed'}</Pill>
          <span>{test.data.message}</span>
        </div>
      ) : null}
    </Dialog>
  );
}

// ---------- migration ----------

function useMigrate() {
  const qc = useQueryClient();
  const notify = useNotify();
  return useMutation({
    mutationFn: (body: MigrateRequest) => api.admin.storage.migrate(body),
    onSuccess: (m, body) => {
      qc.setQueryData<StorageResponse>(qk.admin.storage, (old) => (old ? { ...old, migration: m } : old));
      void qc.invalidateQueries({ queryKey: qk.admin.storage });
      const text: Record<MigrateRequest['action'], string> = {
        start: `Migration started: ${m.source.name} to ${m.dest.name}.`,
        pause: 'Migration paused. It can be resumed any time.',
        resume: 'Migration resumed.',
        remove_source: `Source copies on ${m.source.name} are being removed.`,
      };
      notify.ok(text[body.action]);
    },
    onError: notify.fail,
  });
}

export function MigrationCard({
  migration,
  locations,
  sourceId,
  onSourceChange,
}: {
  migration: Migration | null;
  locations: StorageLocation[];
  sourceId: number | null;
  onSourceChange: (id: number | null) => void;
}) {
  const inProgress = migration !== null && (migration.status === 'running' || migration.status === 'paused');
  return (
    <Card id="migration-card" surface="yellow" shadow="ink" className="flex flex-col gap-3">
      {migration && inProgress ? (
        <MigrationProgress m={migration} />
      ) : (
        <>
          {migration ? <MigrationResult m={migration} /> : <Eyebrow className="text-ink">Migration</Eyebrow>}
          <StartMigrationForm locations={locations} sourceId={sourceId} onSourceChange={onSourceChange} />
        </>
      )}
    </Card>
  );
}

function routeLabel(m: Migration) {
  return `${driveOf(m.source.root_path)} to ${driveOf(m.dest.root_path)}`;
}

function MigrationProgress({ m }: { m: Migration }) {
  const migrate = useMigrate();
  const [logOpen, setLogOpen] = useState(false);
  const paused = m.status === 'paused';
  return (
    <>
      <Eyebrow className="text-ink">
        Migration {paused ? 'paused' : 'running'} · {routeLabel(m)}
      </Eyebrow>
      <span className="font-display text-[32px] leading-[0.92] font-black sm:text-[40px]">
        {formatCount(m.done)} of {formatCount(m.total)}
      </span>
      <ProgressBar value={m.done} max={m.total} label={`Files migrated from ${m.source.name} to ${m.dest.name}`} />
      <span className="text-sm font-semibold">
        Each file checked by SHA-256 before its row switches. {formatCount(m.errors)} error{m.errors === 1 ? '' : 's'}.{' '}
        {paused ? 'Paused; safe to resume later.' : m.eta_seconds !== null ? `About ${formatDuration(m.eta_seconds)} left.` : ''}
      </span>
      <div className="flex flex-wrap gap-2.5">
        {paused ? (
          <Button size="sm" variant="primary" loading={migrate.isPending} onClick={() => migrate.mutate({ action: 'resume' })}>
            <Play className="size-3.5" aria-hidden />
            Resume
          </Button>
        ) : (
          <Button size="sm" loading={migrate.isPending} onClick={() => migrate.mutate({ action: 'pause' })}>
            <Pause className="size-3.5" aria-hidden />
            Pause
          </Button>
        )}
        <Button size="sm" disabled={m.error_samples.length === 0} onClick={() => setLogOpen(true)}>
          View log
        </Button>
      </div>
      <ErrorLogDialog m={m} open={logOpen} onOpenChange={setLogOpen} />
    </>
  );
}

function MigrationResult({ m }: { m: Migration }) {
  const migrate = useMigrate();
  const [logOpen, setLogOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const canRemove = m.status === 'done' && m.verified && !m.source_removed;
  const label =
    m.status === 'failed'
      ? 'Migration failed'
      : m.source_removed
        ? 'Migration done · source copies removed'
        : m.verified
          ? 'Migration done · verified'
          : 'Migration done · not verified';
  return (
    <div className="flex flex-col gap-3 border-b-2 border-ink pb-4">
      <Eyebrow className="text-ink">
        {label} · {routeLabel(m)}
      </Eyebrow>
      <span className="font-display text-[28px] leading-[0.92] font-black">
        {formatCount(m.done)} of {formatCount(m.total)} moved
      </span>
      <span className="text-sm font-semibold">
        {formatCount(m.errors)} error{m.errors === 1 ? '' : 's'}. Started {formatDateTime(m.started_at)}.
        {m.status === 'done' && !m.verified ? ' Some files did not pass the SHA-256 check, so the source copies stay.' : ''}
      </span>
      <div className="flex flex-wrap gap-2.5">
        {canRemove ? (
          <Button size="sm" variant="danger" onClick={() => setConfirmRemove(true)}>
            Remove source copies
          </Button>
        ) : null}
        <Button size="sm" disabled={m.error_samples.length === 0} onClick={() => setLogOpen(true)}>
          View log
        </Button>
      </div>
      <ErrorLogDialog m={m} open={logOpen} onOpenChange={setLogOpen} />
      <ConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title="Remove source copies?"
        body={
          <>
            The original files are deleted from the source drive{' '}
            <span className="font-mono font-bold">{m.source.root_path}</span> ({m.source.name}). Every document now opens
            from <span className="font-mono font-bold">{m.dest.root_path}</span>, where each file was verified by SHA-256.
            This cannot be undone; make sure tonight&apos;s backup has run first.
          </>
        }
        confirmLabel="Delete source files"
        danger
        loading={migrate.isPending}
        onConfirm={() => migrate.mutate({ action: 'remove_source' }, { onSuccess: () => setConfirmRemove(false) })}
      />
    </div>
  );
}

function ErrorLogDialog({ m, open, onOpenChange }: { m: Migration; open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Migration log"
      description={`${formatCount(m.errors)} error${m.errors === 1 ? '' : 's'}; the first ${m.error_samples.length} are shown.`}
      className="max-w-3xl"
    >
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {m.error_samples.map((line, i) => (
          // Lines can repeat, so the index is part of the key.
          <li key={`${i}-${line}`} className="rounded-md border-2 border-ink p-3 font-mono text-sm break-all">
            {line}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

function StartMigrationForm({
  locations,
  sourceId,
  onSourceChange,
}: {
  locations: StorageLocation[];
  sourceId: number | null;
  onSourceChange: (id: number | null) => void;
}) {
  const migrate = useMigrate();
  const active = locations.filter((l) => l.is_active);
  const [destId, setDestId] = useState<number | null>(() => active.find((l) => l.is_writable)?.id ?? null);
  const [confirm, setConfirm] = useState(false);
  const source = active.find((l) => l.id === sourceId) ?? null;
  const dest = active.find((l) => l.id === destId) ?? null;
  const sameDrive = source !== null && dest !== null && source.id === dest.id;
  const ready = source !== null && dest !== null && !sameDrive;

  if (active.length < 2) {
    return (
      <p className="m-0 text-sm font-semibold">
        Add a second active location to move files between drives.
      </p>
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) setConfirm(true);
      }}
    >
      <p className="m-0 text-sm font-semibold">
        Copy every file of one location to another. Each file is checked by SHA-256 before its row switches; the source
        copies stay until you remove them.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="From">
          {(p) => (
            <Select {...p} value={sourceId ?? ''} onChange={(e) => onSourceChange(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Pick a location</option>
              {active.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.root_path}) · {formatCount(l.document_count)} files
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="To" error={sameDrive ? 'Pick a different location' : undefined}>
          {(p) => (
            <Select {...p} value={destId ?? ''} onChange={(e) => setDestId(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Pick a location</option>
              {active.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.root_path}) · {formatBytes(l.free_bytes)} free
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <div>
        <Button type="submit" variant="primary" size="sm" disabled={!ready} loading={migrate.isPending}>
          <Play className="size-3.5" aria-hidden />
          Start migration
        </Button>
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Start migration?"
        body={
          source && dest ? (
            <>
              {formatCount(source.document_count)} files are copied from{' '}
              <span className="font-mono font-bold">{source.root_path}</span> to{' '}
              <span className="font-mono font-bold">{dest.root_path}</span>. Documents keep opening while it runs, and it is
              safe to pause or restart the PC midway. Nothing is deleted from the source.
            </>
          ) : null
        }
        confirmLabel="Start"
        loading={migrate.isPending}
        onConfirm={() =>
          source &&
          dest &&
          migrate.mutate(
            { action: 'start', source_id: source.id, dest_id: dest.id },
            {
              onSuccess: () => {
                setConfirm(false);
                onSourceChange(null);
              },
            },
          )
        }
      />
    </form>
  );
}

// ---------- health check ----------

const PROBLEM_LABEL: Record<HealthReport['problems'][number]['problem'], string> = {
  missing_on_disk: 'Missing on disk',
  orphan_file: 'File with no database row',
  checksum_mismatch: 'Checksum mismatch',
};

function problemCount(r: HealthReport) {
  return r.missing_on_disk + r.orphan_files + r.checksum_mismatches;
}

export function HealthCard({ report }: { report: HealthReport | null }) {
  const qc = useQueryClient();
  const notify = useNotify();
  const [open, setOpen] = useState(false);
  const run = useMutation({
    mutationFn: () => api.admin.storage.healthcheck(),
    onSuccess: (r) => {
      qc.setQueryData<StorageResponse>(qk.admin.storage, (old) => (old ? { ...old, healthcheck: r } : old));
      void qc.invalidateQueries({ queryKey: qk.admin.storage });
      notify.ok(r.running ? 'Health check started.' : 'Health check finished.');
    },
    onError: notify.fail,
  });
  const running = report?.running ?? false;
  const problems = report ? problemCount(report) : 0;

  return (
    <Card shadow="blue" className="flex flex-col gap-3">
      <Eyebrow className="text-blue-shade">
        Health check · {report ? (running ? 'running now' : `last run ${formatDateTime(report.ran_at)}`) : 'never run'}
      </Eyebrow>
      <span className="font-display text-[32px] leading-[0.92] font-black sm:text-[40px]">
        {!report
          ? 'Not checked yet'
          : running
            ? `Checking ${formatCount(report.total)} files`
            : problems === 0
              ? `All ${formatCount(report.total)} found`
              : `${formatCount(problems)} problem${problems === 1 ? '' : 's'} found`}
      </span>
      {report ? (
        <span className="text-sm font-semibold text-fg2">
          {problems === 0 && !running ? <CircleCheck className="mr-1.5 inline size-4 align-[-3px] text-ink" aria-hidden /> : null}
          {formatCount(report.missing_on_disk)} missing on disk · {formatCount(report.orphan_files)} orphan files ·{' '}
          {formatCount(report.checksum_mismatches)} checksum mismatches
          {report.database_bytes !== null ? ` · database ${formatBytes(report.database_bytes)}` : ''}
        </span>
      ) : (
        <span className="text-sm font-semibold text-fg2">
          Scans every document for files missing on disk, files with no database row and checksum mismatches.
        </span>
      )}
      <div className="flex flex-wrap gap-2.5">
        <Button size="sm" variant="primary" loading={run.isPending || running} onClick={() => run.mutate()}>
          {running ? 'Running' : 'Run now'}
        </Button>
        <Button size="sm" disabled={!report} onClick={() => setOpen(true)}>
          Report
        </Button>
      </div>
      {report ? <HealthReportDialog report={report} open={open} onOpenChange={setOpen} /> : null}
    </Card>
  );
}

function HealthReportDialog({
  report,
  open,
  onOpenChange,
}: {
  report: HealthReport;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Health check report"
      description={`Run ${formatDateTime(report.ran_at)} over ${formatCount(report.total)} documents.`}
      className="max-w-4xl"
    >
      {report.problems.length === 0 ? (
        <EmptyState title="No problems">Every document has its file, and every checksum matches.</EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {report.problems.map((p, i) => (
            <li key={`${i}-${p.path}`} className="flex flex-col gap-2 rounded-md border-2 border-ink p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone={p.problem === 'orphan_file' ? 'yellow' : 'pink'} size="sm">
                  {PROBLEM_LABEL[p.problem]}
                </Pill>
                {p.document_id !== null ? (
                  <Link to={`/documents/${p.document_id}`} className="text-sm font-extrabold">
                    Document #{p.document_id}
                  </Link>
                ) : null}
              </div>
              <span className="font-mono text-sm break-all">{p.path}</span>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
