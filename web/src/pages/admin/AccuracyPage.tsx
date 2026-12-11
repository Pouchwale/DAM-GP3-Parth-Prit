import { fieldLabel, formatCount, formatDate, qk, type AccuracyResponse } from '@dam/shared';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { FileDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AdminBody, AdminHeader } from '@/components/layout/admin-layout';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Field, Input } from '@/components/ui/input';
import { Pill } from '@/components/ui/pill';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { api } from '@/lib/api';
import { saveBlob, todayStamp } from '@/lib/download';
import { useDebounced } from '@/lib/hooks';
import { DateFilter, RateBar, TableSkeleton, dateFilterValue, useNotify } from './admin-kit';

/** SPEC "Accuracy targets": a correction rate above 5% triggers a prompt or template review. */
const REVIEW_THRESHOLD = 0.05;

type FieldRow = AccuracyResponse['by_field'][number];
type WeekRow = AccuracyResponse['by_week'][number];

export function AccuracyPage() {
  const notify = useNotify();
  const [vendor, setVendor] = useState('');
  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState('');
  const vendorQ = useDebounced(vendor.trim());
  const from = dateFilterValue(fromText).iso;
  const to = dateFilterValue(toText).iso;
  const query = useMemo(() => ({ vendor: vendorQ || undefined, from, to }), [vendorQ, from, to]);

  const accuracy = useQuery({
    queryKey: qk.admin.accuracy(query),
    queryFn: () => api.admin.accuracy(query),
    placeholderData: keepPreviousData,
  });
  const exportCsv = useMutation({
    mutationFn: () => api.admin.accuracyCsv(query),
    onSuccess: (blob) => {
      saveBlob(blob, `accuracy-${todayStamp()}.csv`);
      notify.ok('Accuracy CSV saved to Downloads.');
    },
    onError: notify.fail,
  });

  return (
    <AdminBody>
      <AdminHeader
        section="Accuracy"
        title="How well it reads"
        intro="Auto-pass is the share of fields that came out green; correction rate is the share a person had to change. A field corrected more than 5% of the time needs its prompt or template reviewed."
        actions={
          <Button size="lg" loading={exportCsv.isPending} onClick={() => exportCsv.mutate()}>
            <FileDown className="size-4" aria-hidden />
            Export CSV
          </Button>
        }
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Vendor">
          {(p) => <Input {...p} type="search" placeholder="All vendors" value={vendor} onChange={(e) => setVendor(e.target.value)} />}
        </Field>
        <DateFilter label="From" value={fromText} onChange={setFromText} />
        <DateFilter label="To" value={toText} onChange={setToText} />
      </div>

      {accuracy.isPending ? (
        <TableSkeleton />
      ) : accuracy.error && !accuracy.data ? (
        <ErrorState error={accuracy.error} onRetry={() => void accuracy.refetch()} />
      ) : accuracy.data ? (
        <>
          <section className="flex flex-col gap-3" aria-labelledby="by-field">
            <h2 id="by-field" className="text-[28px] sm:text-[32px]">
              By field
            </h2>
            <ByFieldTable rows={accuracy.data.by_field} />
          </section>
          <section className="flex flex-col gap-3" aria-labelledby="by-week">
            <h2 id="by-week" className="text-[28px] sm:text-[32px]">
              By week
            </h2>
            <ByWeekTable rows={accuracy.data.by_week} />
          </section>
        </>
      ) : null}
    </AdminBody>
  );
}

const noData = (
  <EmptyState title="No completed documents">
    Rates appear once documents in this range have been reviewed and marked complete.
  </EmptyState>
);

function ByFieldTable({ rows }: { rows: FieldRow[] }) {
  const columns = useMemo<Column<FieldRow>[]>(
    () => [
      { id: 'field', header: 'Field', width: '26%', rowHeader: true, cell: (r) => fieldLabel(r.field) },
      { id: 'docs', header: 'Documents', width: '12%', align: 'right', cell: (r) => formatCount(r.documents) },
      {
        id: 'auto',
        header: 'Auto-pass rate',
        width: '24%',
        cell: (r) => <RateBar rate={r.auto_pass_rate} label={`${fieldLabel(r.field)} auto-pass`} tone="blue" />,
      },
      {
        id: 'corr',
        header: 'Correction rate',
        width: '38%',
        cell: (r) => {
          const high = r.correction_rate > REVIEW_THRESHOLD;
          return (
            <span className="flex flex-wrap items-center gap-3">
              <RateBar rate={r.correction_rate} label={`${fieldLabel(r.field)} correction`} tone={high ? 'pink' : 'ink'} />
              {high ? <Pill tone="pink" size="sm">Review prompt</Pill> : null}
            </span>
          );
        },
      },
    ],
    [],
  );
  return <DataTable rows={rows} columns={columns} rowKey={(r) => r.field} caption="Accuracy by field" minWidth={760} empty={noData} />;
}

function ByWeekTable({ rows }: { rows: WeekRow[] }) {
  const columns = useMemo<Column<WeekRow>[]>(
    () => [
      { id: 'week', header: 'Week starting', width: '22%', rowHeader: true, cell: (r) => formatDate(r.week_start) },
      { id: 'docs', header: 'Documents', width: '14%', align: 'right', cell: (r) => formatCount(r.documents) },
      {
        id: 'auto',
        header: 'Auto-pass rate',
        width: '32%',
        cell: (r) => <RateBar rate={r.auto_pass_rate} label={`Week of ${formatDate(r.week_start)} auto-pass`} tone="blue" />,
      },
      {
        id: 'corr',
        header: 'Correction rate',
        width: '32%',
        cell: (r) => (
          <RateBar
            rate={r.correction_rate}
            label={`Week of ${formatDate(r.week_start)} correction`}
            tone={r.correction_rate > REVIEW_THRESHOLD ? 'pink' : 'ink'}
          />
        ),
      },
    ],
    [],
  );
  return <DataTable rows={rows} columns={columns} rowKey={(r) => r.week_start} caption="Accuracy by week" minWidth={680} empty={noData} />;
}
