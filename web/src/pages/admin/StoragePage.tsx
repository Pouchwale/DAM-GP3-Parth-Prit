import { formatBytes, formatCount, qk, type StorageLocation } from '@dam/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AdminBody, AdminHeader } from '@/components/layout/admin-layout';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Pill } from '@/components/ui/pill';
import { EmptyState, QueryBoundary } from '@/components/ui/states';
import { api } from '@/lib/api';
import { TableSkeleton, useNotify } from './admin-kit';
import { HealthCard, LocationDialog, MigrationCard } from './storage-parts';

/** SPEC: low-space alert below 10% free. */
function isLowSpace(l: StorageLocation) {
  return l.free_bytes !== null && l.total_bytes !== null && l.total_bytes > 0 && l.free_bytes / l.total_bytes < 0.1;
}

function RolePill({ l }: { l: StorageLocation }) {
  if (!l.is_active) return <Pill tone="muted">Inactive</Pill>;
  if (l.is_writable) return <Pill tone="blue">New uploads</Pill>;
  return <Pill tone="white">Read only</Pill>;
}

type LocationDialogState = { mode: 'add' } | { mode: 'edit'; location: StorageLocation } | null;

export function StoragePage() {
  const storage = useQuery({
    queryKey: qk.admin.storage,
    queryFn: () => api.admin.storage.get(),
    // Keep the migration and health-check numbers moving while either is at work.
    refetchInterval: (q) => {
      const d = q.state.data;
      return d && (d.migration?.status === 'running' || d.healthcheck?.running) ? 3000 : false;
    },
  });
  const [locDialog, setLocDialog] = useState<LocationDialogState>(null);
  const [makeWritable, setMakeWritable] = useState<StorageLocation | null>(null);
  const [migrateFrom, setMigrateFrom] = useState<number | null>(null);

  return (
    <AdminBody>
      <AdminHeader
        section="Storage locations"
        title="Where the files live"
        intro="Each document stores a location plus a relative path — never a full path. Change the root here and every file resolves to the new drive at once."
        actions={
          <Button variant="primary" size="lg" onClick={() => setLocDialog({ mode: 'add' })}>
            <Plus className="size-4" aria-hidden />
            Add location
          </Button>
        }
      />
      <QueryBoundary query={storage} loading={<TableSkeleton rows={3} />}>
        {(data) => (
          <>
            <LocationsTable
              rows={data.items}
              onEdit={(l) => setLocDialog({ mode: 'edit', location: l })}
              onWritable={setMakeWritable}
              onMigrate={(l) => {
                setMigrateFrom(l.id);
                document.getElementById('migration-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}
              onAdd={() => setLocDialog({ mode: 'add' })}
            />
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <MigrationCard
                migration={data.migration}
                locations={data.items}
                sourceId={migrateFrom}
                onSourceChange={setMigrateFrom}
              />
              <HealthCard report={data.healthcheck} />
            </div>
          </>
        )}
      </QueryBoundary>

      {locDialog ? (
        <LocationDialog
          location={locDialog.mode === 'edit' ? locDialog.location : null}
          onClose={() => setLocDialog(null)}
        />
      ) : null}
      {makeWritable ? <WritableConfirm location={makeWritable} onClose={() => setMakeWritable(null)} /> : null}
    </AdminBody>
  );
}

function LocationsTable({
  rows,
  onEdit,
  onWritable,
  onMigrate,
  onAdd,
}: {
  rows: StorageLocation[];
  onEdit: (l: StorageLocation) => void;
  onWritable: (l: StorageLocation) => void;
  onMigrate: (l: StorageLocation) => void;
  onAdd: () => void;
}) {
  const columns = useMemo<Column<StorageLocation>[]>(
    () => [
      { id: 'name', header: 'Name', width: '16%', rowHeader: true, cell: (l) => l.name },
      { id: 'root', header: 'Root path', width: '15%', mono: true, cell: (l) => l.root_path },
      {
        id: 'docs',
        header: 'Documents',
        width: '11%',
        align: 'right',
        cell: (l) => (l.document_count > 0 ? formatCount(l.document_count) : '—'),
      },
      {
        id: 'free',
        header: 'Free space',
        width: '17%',
        cell: (l) =>
          l.free_bytes === null || l.total_bytes === null ? (
            <span className="text-fg2">Drive not found</span>
          ) : (
            <span className="flex flex-wrap items-center gap-2">
              {formatBytes(l.free_bytes)} of {formatBytes(l.total_bytes)}
              {isLowSpace(l) ? <Pill tone="orange" size="sm">Low space</Pill> : null}
            </span>
          ),
      },
      { id: 'role', header: 'Role', width: '14%', cell: (l) => <RolePill l={l} /> },
      {
        id: 'actions',
        header: 'Actions',
        width: '27%',
        cell: (l) => (
          <div className="flex min-w-[300px] flex-wrap gap-2">
            <Button size="sm" onClick={() => onEdit(l)} aria-label={`Edit ${l.name}`}>
              Edit
            </Button>
            {l.is_active && !l.is_writable ? (
              <Button size="sm" onClick={() => onWritable(l)} aria-label={`Set ${l.name} as the location for new uploads`}>
                Set writable
              </Button>
            ) : null}
            {l.document_count > 0 ? (
              <Button size="sm" variant="ghost" onClick={() => onMigrate(l)} aria-label={`Migrate files from ${l.name}`}>
                Migrate
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [onEdit, onWritable, onMigrate],
  );
  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(l) => l.id}
      caption="Storage locations"
      minWidth={980}
      empty={
        <EmptyState title="No storage location" action={<Button variant="primary" onClick={onAdd}>Add location</Button>}>
          Add the folder where scans are kept, for example D:\Scans. Uploads are refused until one location is writable.
        </EmptyState>
      }
    />
  );
}

function WritableConfirm({ location, onClose }: { location: StorageLocation; onClose: () => void }) {
  const qc = useQueryClient();
  const notify = useNotify();
  const update = useMutation({
    mutationFn: () => api.admin.storage.update(location.id, { is_writable: true }),
    onSuccess: () => {
      notify.ok(`New uploads now go to ${location.name}.`);
      void qc.invalidateQueries({ queryKey: qk.admin.storage });
      void qc.invalidateQueries({ queryKey: qk.stats });
      onClose();
    },
    onError: notify.fail,
  });
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Send new uploads here?"
      body={
        <>
          From now on every new upload is saved under <span className="font-mono font-bold">{location.root_path}</span> ({location.name}).
          Files already stored stay where they are and keep opening from their own location.
        </>
      }
      confirmLabel="Set writable"
      loading={update.isPending}
      onConfirm={() => update.mutate()}
    />
  );
}
