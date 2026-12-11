import {
  DOC_STATUS_LABEL,
  DOC_STATUSES,
  DOC_TYPE_LABEL,
  DOC_TYPES,
  PAGE_SIZE,
  parseDisplayDate,
  qk,
  SEARCH_SORTS,
  type SearchParams,
} from '@dam/shared';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Download, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { DocumentsTable } from '@/components/document/documents-table';
import { PageBand, PageBody } from '@/components/layout/page-band';
import { SearchBox } from '@/components/search/search-box';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { EmptyState, ErrorState, errorMessage, Skeleton } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { saveBlob, todayStamp } from '@/lib/download';

const SORT_LABEL: Record<(typeof SEARCH_SORTS)[number], string> = {
  relevance: 'Best match',
  date: 'Document date',
  amount: 'Amount',
  uploaded: 'Upload time',
};

/** Filter keys kept in the URL so a search can be bookmarked and shared on the LAN. */
const TEXT_KEYS = ['q', 'department', 'from', 'to', 'vendor', 'buyer', 'hsn', 'min_total', 'max_total', 'uploaded_by'] as const;

function readParams(sp: URLSearchParams): SearchParams {
  const p: SearchParams = { page: Number(sp.get('page')) || 1, page_size: PAGE_SIZE };
  for (const k of TEXT_KEYS) {
    const v = sp.get(k);
    if (v) (p as Record<string, unknown>)[k] = v;
  }
  const type = sp.get('type');
  if (type && (DOC_TYPES as readonly string[]).includes(type)) p.type = type as SearchParams['type'];
  const status = sp.get('status');
  if (status && (DOC_STATUSES as readonly string[]).includes(status)) p.status = status as SearchParams['status'];
  const sort = sp.get('sort');
  if (sort && (SEARCH_SORTS as readonly string[]).includes(sort)) p.sort = sort as SearchParams['sort'];
  const company = Number(sp.get('company_id'));
  if (company) p.company_id = company;
  return p;
}

type Draft = Record<string, string>;

/** Filters edited in the sidebar; dates typed as dd/mm/yyyy and sent as ISO. */
function Filters({ params, onApply, onClear }: { params: SearchParams; onApply: (d: Draft) => void; onClear: () => void }) {
  const meta = useQuery({ queryKey: qk.meta, queryFn: api.meta, staleTime: 10 * 60_000 });
  const toDisplay = (iso?: string) => (iso ? iso.split('-').reverse().join('/') : '');
  const [d, setD] = useState<Draft>({
    type: params.type ?? '',
    status: params.status ?? '',
    company_id: params.company_id ? String(params.company_id) : '',
    department: params.department ?? '',
    from: toDisplay(params.from),
    to: toDisplay(params.to),
    vendor: params.vendor ?? '',
    buyer: params.buyer ?? '',
    hsn: params.hsn ?? '',
    min_total: params.min_total ?? '',
    max_total: params.max_total ?? '',
    uploaded_by: params.uploaded_by ?? '',
  });
  const [errors, setErrors] = useState<Draft>({});
  const set = (k: string) => (e: { target: { value: string } }) => setD((x) => ({ ...x, [k]: e.target.value }));

  const apply = (e: React.FormEvent) => {
    e.preventDefault();
    const out: Draft = { ...d };
    const errs: Draft = {};
    for (const k of ['from', 'to'] as const) {
      if (!d[k]) continue;
      const iso = parseDisplayDate(d[k]!);
      if (iso) out[k] = iso;
      else errs[k] = 'Use dd/mm/yyyy';
    }
    for (const k of ['min_total', 'max_total'] as const) {
      if (d[k] && !/^\d+(\.\d{1,2})?$/.test(d[k]!.replace(/,/g, ''))) errs[k] = 'Rupees, e.g. 25000';
      else if (d[k]) out[k] = d[k]!.replace(/,/g, '');
    }
    setErrors(errs);
    if (Object.keys(errs).length === 0) onApply(out);
  };

  return (
    <form onSubmit={apply} className="flex flex-col gap-4" aria-label="Filters">
      <Field label="Type">
        {(p) => (
          <Select {...p} value={d.type} onChange={set('type')}>
            <option value="">All types</option>
            {DOC_TYPES.map((t) => (
              <option key={t} value={t}>{DOC_TYPE_LABEL[t]}</option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Status">
        {(p) => (
          <Select {...p} value={d.status} onChange={set('status')}>
            <option value="">Any status</option>
            {DOC_STATUSES.map((s) => (
              <option key={s} value={s}>{DOC_STATUS_LABEL[s]}</option>
            ))}
          </Select>
        )}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="From" error={errors.from}>
          {(p) => <Input {...p} inputMode="numeric" placeholder="dd/mm/yyyy" value={d.from} onChange={set('from')} />}
        </Field>
        <Field label="To" error={errors.to}>
          {(p) => <Input {...p} inputMode="numeric" placeholder="dd/mm/yyyy" value={d.to} onChange={set('to')} />}
        </Field>
      </div>
      <Field label="Vendor">{(p) => <Input {...p} value={d.vendor} onChange={set('vendor')} />}</Field>
      <Field label="Buyer">{(p) => <Input {...p} value={d.buyer} onChange={set('buyer')} />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Min total" error={errors.min_total}>
          {(p) => <Input {...p} inputMode="decimal" value={d.min_total} onChange={set('min_total')} />}
        </Field>
        <Field label="Max total" error={errors.max_total}>
          {(p) => <Input {...p} inputMode="decimal" value={d.max_total} onChange={set('max_total')} />}
        </Field>
      </div>
      <Field label="HSN code">{(p) => <Input {...p} inputMode="numeric" value={d.hsn} onChange={set('hsn')} />}</Field>
      {meta.data && meta.data.companies.length > 1 ? (
        <Field label="Company">
          {(p) => (
            <Select {...p} value={d.company_id} onChange={set('company_id')}>
              <option value="">All companies</option>
              {meta.data.companies.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          )}
        </Field>
      ) : null}
      {meta.data && meta.data.departments.length ? (
        <Field label="Department">
          {(p) => (
            <Select {...p} value={d.department} onChange={set('department')}>
              <option value="">All departments</option>
              {meta.data.departments.map((x) => (
                <option key={x} value={x}>{x}</option>
              ))}
            </Select>
          )}
        </Field>
      ) : null}
      <Field label="Uploaded by">{(p) => <Input {...p} value={d.uploaded_by} onChange={set('uploaded_by')} />}</Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary">Apply filters</Button>
        <Button onClick={onClear}>Clear</Button>
      </div>
    </form>
  );
}

export function SearchPage() {
  const [sp, setSp] = useSearchParams();
  const params = readParams(sp);
  const [showFilters, setShowFilters] = useState(false);
  const { can } = useAuth();
  const toast = useToast();

  const results = useQuery({
    queryKey: qk.search(params),
    queryFn: ({ signal }) => api.search(params, signal),
    placeholderData: keepPreviousData,
  });

  const exportCsv = useMutation({
    mutationFn: () => api.exportCsv({ ...params, page: undefined, page_size: undefined }),
    onSuccess: (blob) => saveBlob(blob, `documents-${todayStamp()}.csv`),
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  const update = (patch: Record<string, string | undefined>, keepPage = false) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!keepPage) next.delete('page');
    setSp(next);
  };

  const activeFilters = [...sp.keys()].filter((k) => !['q', 'page', 'sort'].includes(k)).length;
  const filterKeys = ['type', 'status', 'company_id', 'department', 'from', 'to', 'vendor', 'buyer', 'hsn', 'min_total', 'max_total', 'uploaded_by'];

  return (
    <>
      <PageBand tone="pink" size="compact" title="Search" eyebrow="Every word on every page">
        <SearchBox key={params.q ?? ''} initial={params.q ?? ''} onSearch={(q) => update({ q })} size="md" />
      </PageBand>
      <PageBody className="lg:flex-row lg:items-start">
        <aside className={cn('w-full shrink-0 lg:sticky lg:top-6 lg:block lg:w-80', !showFilters && 'hidden')}>
          <Card shadow="inkSm">
            <div className="mb-4 flex items-center gap-2">
              <h2 className="text-2xl">Filters</h2>
              <Button size="icon" className="ml-auto size-9 lg:hidden" aria-label="Close filters" onClick={() => setShowFilters(false)}>
                <X className="size-4" aria-hidden />
              </Button>
            </div>
            <Filters
              key={sp.toString()}
              params={params}
              onApply={(d) => {
                update(Object.fromEntries(filterKeys.map((k) => [k, d[k] || undefined])));
                setShowFilters(false);
              }}
              onClear={() => update(Object.fromEntries(filterKeys.map((k) => [k, undefined])))}
            />
          </Card>
        </aside>
        <section className="flex min-w-0 flex-1 flex-col gap-4" aria-label="Results">
          <div className="flex flex-wrap items-center gap-3">
            <Button className="lg:hidden" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
              <SlidersHorizontal className="size-4" aria-hidden />
              Filters{activeFilters ? ` · ${activeFilters}` : ''}
            </Button>
            <label className="flex items-center gap-2 text-xs font-extrabold caps">
              Sort
              <Select
                className="w-auto py-2"
                value={params.sort ?? (params.q ? 'relevance' : 'uploaded')}
                onChange={(e) => update({ sort: e.target.value })}
              >
                {SEARCH_SORTS.map((s) => (
                  <option key={s} value={s}>{SORT_LABEL[s]}</option>
                ))}
              </Select>
            </label>
            {can('export') ? (
              <Button className="ml-auto" loading={exportCsv.isPending} onClick={() => exportCsv.mutate()}>
                <Download className="size-4" aria-hidden />
                Export CSV
              </Button>
            ) : null}
          </div>
          {results.isPending ? (
            <Skeleton className="h-96" />
          ) : results.error || !results.data ? (
            <ErrorState error={results.error} onRetry={() => void results.refetch()} />
          ) : (
            <div className={cn('flex flex-col gap-4 transition-opacity', results.isPlaceholderData && 'opacity-60')}>
              <p className="m-0 text-sm font-bold" aria-live="polite">
                {results.data.total === 1 ? '1 document' : `${results.data.total.toLocaleString('en-IN')} documents`}
                {params.q ? ` for “${params.q}”` : ''}
              </p>
              <DocumentsTable
                rows={results.data.items}
                caption="Search results"
                withThumbs
                empty={
                  <EmptyState title="No documents found">
                    Check the spelling, try part of the number, or clear some filters. Search matches GST numbers,
                    names, numbers and any word printed or written on the page.
                  </EmptyState>
                }
              />
              <Pagination
                page={params.page ?? 1}
                pageSize={PAGE_SIZE}
                total={results.data.total}
                onPage={(page) => update({ page: String(page) }, true)}
              />
            </div>
          )}
        </section>
      </PageBody>
    </>
  );
}
