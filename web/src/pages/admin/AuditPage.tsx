import { formatDateTime, qk, type AuditEntry } from '@dam/shared';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { FileDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { AdminBody, AdminHeader } from '@/components/layout/admin-layout';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Field, Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Pill } from '@/components/ui/pill';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { api } from '@/lib/api';
import { saveBlob, todayStamp } from '@/lib/download';
import { useDebounced } from '@/lib/hooks';
import { DateFilter, TableSkeleton, dateFilterValue, useNotify } from './admin-kit';

interface Filters {
  user: string;
  action: string;
  from: string;
  to: string;
  doc: string;
}
const EMPTY: Filters = { user: '', action: '', from: '', to: '', doc: '' };

export function AuditPage() {
  const notify = useNotify();
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [page, setPage] = useState(1);
  const typed = useDebounced(filters);
  const docId = /^\d+$/.test(typed.doc.trim()) ? Number(typed.doc.trim()) : undefined;
  const docError = filters.doc.trim() !== '' && !/^\d+$/.test(filters.doc.trim()) ? 'Enter a document number' : undefined;

  const base = useMemo(
    () => ({
      user: typed.user.trim() || undefined,
      action: typed.action.trim() || undefined,
      from: dateFilterValue(typed.from).iso,
      to: dateFilterValue(typed.to).iso,
      document_id: docId,
    }),
    [typed, docId],
  );
  const query = useMemo(() => ({ ...base, page }), [base, page]);

  const audit = useQuery({
    queryKey: qk.admin.audit(query),
    queryFn: () => api.admin.audit(query),
    placeholderData: keepPreviousData,
  });
  const exportCsv = useMutation({
    mutationFn: () => api.admin.auditCsv(base),
    onSuccess: (blob) => {
      saveBlob(blob, `audit-log-${todayStamp()}.csv`);
      notify.ok('Audit log CSV saved to Downloads.');
    },
    onError: notify.fail,
  });

  const set = (key: keyof Filters) => (value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  const filtered = Object.values(filters).some((v) => v.trim() !== '');

  const columns = useMemo<Column<AuditEntry>[]>(
    () => [
      { id: 'at', header: 'Time', width: '16%', cell: (e) => <span className="whitespace-nowrap">{formatDateTime(e.at)}</span> },
      { id: 'user', header: 'User', width: '14%', cell: (e) => e.user ?? <span className="text-fg2">System</span> },
      {
        id: 'action',
        header: 'Action',
        width: '18%',
        cell: (e) => (
          <Pill size="sm" className="font-mono normal-case tracking-normal">
            {e.action}
          </Pill>
        ),
      },
      {
        id: 'doc',
        header: 'Document',
        width: '11%',
        cell: (e) =>
          e.document_id !== null ? (
            <Link to={`/documents/${e.document_id}`} className="font-bold">
              #{e.document_id}
            </Link>
          ) : (
            '—'
          ),
      },
      {
        id: 'detail',
        header: 'Detail',
        width: '41%',
        cell: (e) => <span className="block leading-[1.45] break-words">{e.detail ?? '—'}</span>,
      },
    ],
    [],
  );

  return (
    <AdminBody>
      <AdminHeader
        section="Audit log"
        title="Who did what"
        intro="Every sign-in, upload, correction, deletion and setting change, with user and time. The log is append-only."
        actions={
          <Button size="lg" loading={exportCsv.isPending} onClick={() => exportCsv.mutate()}>
            <FileDown className="size-4" aria-hidden />
            Export CSV
          </Button>
        }
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="User">
          {(p) => <Input {...p} type="search" placeholder="Username" value={filters.user} onChange={(e) => set('user')(e.target.value)} />}
        </Field>
        <Field label="Action">
          {(p) => (
            <Input {...p} type="search" placeholder="e.g. login, correct" value={filters.action} onChange={(e) => set('action')(e.target.value)} />
          )}
        </Field>
        <DateFilter label="From" value={filters.from} onChange={set('from')} />
        <DateFilter label="To" value={filters.to} onChange={set('to')} />
        <Field label="Document no." error={docError}>
          {(p) => <Input {...p} inputMode="numeric" placeholder="e.g. 123" value={filters.doc} onChange={(e) => set('doc')(e.target.value)} />}
        </Field>
      </div>
      {filtered ? (
        <div>
          <Button size="sm" variant="ghost" onClick={() => { setFilters(EMPTY); setPage(1); }}>
            Clear filters
          </Button>
        </div>
      ) : null}

      {audit.isPending ? (
        <TableSkeleton rows={8} />
      ) : audit.error && !audit.data ? (
        <ErrorState error={audit.error} onRetry={() => void audit.refetch()} />
      ) : audit.data ? (
        <div className="flex flex-col gap-4">
          <DataTable
            rows={audit.data.items}
            columns={columns}
            rowKey={(e) => e.id}
            caption="Audit log"
            minWidth={900}
            className={audit.isPlaceholderData ? 'opacity-60' : undefined}
            empty={
              <EmptyState title={filtered ? 'Nothing matches' : 'No entries yet'}>
                {filtered ? 'Widen the dates or clear a filter.' : 'Actions appear here as people use the system.'}
              </EmptyState>
            }
          />
          <Pagination page={audit.data.page} pageSize={audit.data.page_size} total={audit.data.total} onPage={setPage} />
        </div>
      ) : null}
    </AdminBody>
  );
}
