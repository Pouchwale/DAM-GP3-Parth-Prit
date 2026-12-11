import {
  ACCEPTED_UPLOAD_TYPES,
  DOC_TYPE_LABEL,
  formatBytes,
  MAX_UPLOAD_BYTES,
  qk,
  UPLOAD_DOC_TYPES,
  type DocStatus,
  type Job,
} from '@dam/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileUp, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Link } from 'react-router';
import { StatusBadge } from '@/components/document/badges';
import { PageBand, PageBody, SectionTitle } from '@/components/layout/page-band';
import { Button } from '@/components/ui/button';
import { Card, Eyebrow } from '@/components/ui/card';
import { ChoicePills } from '@/components/ui/choice-pills';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Field, Select } from '@/components/ui/input';
import { Pill } from '@/components/ui/pill';
import { errorMessage } from '@/components/ui/states';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';

type UploadDocType = (typeof UPLOAD_DOC_TYPES)[number];

type ItemState =
  | { kind: 'ready' }
  | { kind: 'rejected'; reason: string }
  | { kind: 'uploading' }
  | { kind: 'failed'; reason: string }
  | { kind: 'sent'; documentId: number; jobId: number; status: DocStatus };

interface Item {
  key: string;
  file: File;
  docType: UploadDocType;
  state: ItemState;
}

type SentItem = Item & { state: Extract<ItemState, { kind: 'sent' }> };

function check(file: File): string | null {
  if (!(ACCEPTED_UPLOAD_TYPES as readonly string[]).includes(file.type)) return 'Only PDF, JPG or PNG';
  if (file.size > MAX_UPLOAD_BYTES) return `Over ${formatBytes(MAX_UPLOAD_BYTES)}`;
  if (file.size === 0) return 'Empty file';
  return null;
}

/** Polls one OCR job until the worker is done with it, then shows the document's status. */
function JobStatus({ item, onStatus }: { item: SentItem; onStatus: (s: DocStatus) => void }) {
  const live = item.state.status === 'queued' || item.state.status === 'processing';
  const job = useQuery({
    queryKey: qk.job(item.state.jobId),
    queryFn: ({ signal }) => api.jobs.get(item.state.jobId, signal),
    enabled: live,
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return s === 'done' || s === 'failed' || s === 'cancelled' ? false : 2_000;
    },
  });
  const data: Job | undefined = job.data;
  useEffect(() => {
    if (data?.document_status && data.document_status !== item.state.status) onStatus(data.document_status);
  }, [data?.document_status, item.state.status, onStatus]);

  const status = data?.document_status ?? item.state.status;
  const label = status === 'processing' && data?.step ? data.step : undefined;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge status={status} label={label} />
      {status === 'failed' && data?.error ? <span className="text-xs font-semibold">{data.error}</span> : null}
    </div>
  );
}

export function UploadPage() {
  const [docType, setDocType] = useState<UploadDocType>('purchase_invoice');
  const [companyId, setCompanyId] = useState('');
  const [department, setDepartment] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const [sending, setSending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const meta = useQuery({ queryKey: qk.meta, queryFn: api.meta, staleTime: 10 * 60_000 });

  // One company: preselect it.
  useEffect(() => {
    if (meta.data?.companies.length === 1 && !companyId) setCompanyId(String(meta.data.companies[0]!.id));
  }, [meta.data, companyId]);

  const add = (files: FileList | File[]) => {
    const next = Array.from(files).map<Item>((file) => {
      const reason = check(file);
      return {
        key: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
        file,
        docType,
        state: reason ? { kind: 'rejected', reason } : { kind: 'ready' },
      };
    });
    setItems((xs) => [...xs, ...next]);
  };

  const patch = (key: string, state: ItemState) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, state } : x)));

  const ready = items.filter((i) => i.state.kind === 'ready' || i.state.kind === 'failed');
  const needsCompany = (meta.data?.companies.length ?? 0) > 1 && !companyId;

  /** One request per file so a bad file does not fail the batch and each row shows its own state. */
  const start = async () => {
    setSending(true);
    for (const item of ready) {
      patch(item.key, { kind: 'uploading' });
      const form = new FormData();
      form.append('files', item.file, item.file.name);
      form.append('doc_type', item.docType);
      if (companyId) form.append('company_id', companyId);
      if (department) form.append('department', department);
      try {
        const res = await api.documents.upload(form);
        const doc = res.documents[0];
        if (!doc) throw new Error('The server did not return the document.');
        patch(item.key, { kind: 'sent', documentId: doc.id, jobId: doc.job_id, status: doc.status });
      } catch (err) {
        patch(item.key, { kind: 'failed', reason: errorMessage(err) });
      }
    }
    setSending(false);
    void queryClient.invalidateQueries({ queryKey: qk.stats });
    void queryClient.invalidateQueries({ queryKey: qk.searchAll });
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files.length) add(e.dataTransfer.files);
  };

  const columns: Column<Item>[] = [
    { id: 'file', header: 'File', rowHeader: true, cell: (i) => <span className="break-all">{i.file.name}</span> },
    { id: 'type', header: 'Type', width: '18%', cell: (i) => DOC_TYPE_LABEL[i.docType] },
    { id: 'size', header: 'Size', width: '10%', align: 'right', cell: (i) => formatBytes(i.file.size) },
    {
      id: 'status',
      header: 'Status',
      width: '30%',
      cell: (i) => {
        const s = i.state;
        if (s.kind === 'ready') return <Pill tone="muted">Ready</Pill>;
        if (s.kind === 'uploading') return <Pill tone="orange">Uploading…</Pill>;
        if (s.kind === 'rejected') return <Pill tone="pink">Not accepted · {s.reason}</Pill>;
        if (s.kind === 'failed')
          return (
            <div className="flex flex-col gap-1">
              <Pill tone="pink" className="self-start">Upload failed</Pill>
              <span className="text-xs font-semibold">{s.reason}</span>
            </div>
          );
        return <JobStatus item={i as SentItem} onStatus={(status) => patch(i.key, { ...s, status })} />;
      },
    },
    {
      id: 'action',
      header: <span className="sr-only">Action</span>,
      width: '120px',
      align: 'right',
      cell: (i) => {
        const s = i.state;
        if (s.kind === 'sent') {
          const href = s.status === 'needs_review' ? `/review/${s.documentId}` : `/documents/${s.documentId}`;
          return (
            <Button asChild size="sm">
              <Link to={href}>{s.status === 'needs_review' ? 'Review' : 'Open'}</Link>
            </Button>
          );
        }
        if (s.kind === 'uploading') return null;
        return (
          <Button size="sm" variant="ghost" aria-label={`Remove ${i.file.name}`} onClick={() => setItems((xs) => xs.filter((x) => x.key !== i.key))}>
            <Trash2 className="size-4" aria-hidden />
          </Button>
        );
      },
    },
  ];

  const sentCount = items.filter((i) => i.state.kind === 'sent').length;

  return (
    <>
      <PageBand
        tone="blue"
        title="Upload invoices and challans"
        lead="Drop scans or PDFs. The server reads every field and puts doubtful ones in the review queue."
      />
      <PageBody>
        <div className="grid grid-cols-1 gap-8 xl:grid-cols-[1fr_360px]">
          <div className="flex min-w-0 flex-col gap-6">
            <ChoicePills
              legend="What are you uploading?"
              options={UPLOAD_DOC_TYPES.map((t) => ({ value: t, label: DOC_TYPE_LABEL[t] }))}
              value={docType}
              onChange={setDocType}
            />
            {meta.data && (meta.data.companies.length > 1 || meta.data.departments.length > 0) ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {meta.data.companies.length > 1 ? (
                  <Field label="Company" error={needsCompany && items.length ? 'Pick the company' : undefined}>
                    {(p) => (
                      <Select {...p} value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                        <option value="">Choose…</option>
                        {meta.data.companies.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </Select>
                    )}
                  </Field>
                ) : null}
                {meta.data.departments.length ? (
                  <Field label="Department (optional)">
                    {(p) => (
                      <Select {...p} value={department} onChange={(e) => setDepartment(e.target.value)}>
                        <option value="">None</option>
                        {meta.data.departments.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </Select>
                    )}
                  </Field>
                ) : null}
              </div>
            ) : null}

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cn(
                'flex flex-col items-center justify-center gap-4 rounded-lg border-3 border-dashed border-ink px-6 py-12 text-center shadow-stamp-xl transition-colors',
                dragging ? 'bg-yellow-shade' : 'bg-yellow',
              )}
            >
              <FileUp className="size-12" aria-hidden />
              <h2 className="text-[32px] sm:text-[40px]">Drop files here</h2>
              <p className="m-0 max-w-md text-base font-bold">
                PDF, JPG or PNG, up to {formatBytes(MAX_UPLOAD_BYTES)} each. Many files at once is fine: each one becomes its own
                document.
              </p>
              <input
                ref={inputRef}
                type="file"
                multiple
                accept={ACCEPTED_UPLOAD_TYPES.join(',')}
                className="sr-only"
                id="upload-input"
                onChange={(e) => {
                  if (e.target.files) add(e.target.files);
                  e.target.value = '';
                }}
              />
              <Button variant="secondary" size="lg" onClick={() => inputRef.current?.click()}>
                Choose files
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <Button variant="primary" size="lg" disabled={ready.length === 0 || needsCompany} loading={sending} onClick={() => void start()}>
                Start reading{ready.length ? ` · ${ready.length} file${ready.length === 1 ? '' : 's'}` : ''}
              </Button>
              {items.length && !sending ? (
                <Button variant="ghost" onClick={() => setItems((xs) => xs.filter((x) => x.state.kind === 'sent'))}>
                  Clear unsent
                </Button>
              ) : null}
              {user ? <span className="text-sm font-semibold text-fg2">Uploaded as {user.display_name}</span> : null}
            </div>

            {items.length ? (
              <section className="flex flex-col gap-4">
                <SectionTitle>This batch</SectionTitle>
                <DataTable rows={items} columns={columns} rowKey={(i) => i.key} caption="Files in this batch" minWidth={760} />
                {sentCount ? (
                  <p className="m-0 text-sm font-semibold text-fg2">
                    You can leave this page: reading continues on the server. Finished documents show in{' '}
                    <Link to="/review">Review</Link> or <Link to="/search">Search</Link>.
                  </p>
                ) : null}
              </section>
            ) : null}
          </div>

          <Card surface="white" shadow="blue" className="flex h-fit flex-col gap-4">
            <Eyebrow>What happens next</Eyebrow>
            <ol className="m-0 flex list-none flex-col gap-4 p-0">
              {[
                ['Straighten and clean', 'The page is deskewed and cropped so small print reads well.'],
                ['Read every field', 'The AI reads printed and handwritten text twice and compares the two reads.'],
                ['Check the numbers', `GSTIN checksum, totals, dates and amounts in words are checked by rules.`],
                ['You confirm the doubtful ones', `Green fields are saved; yellow and red ones wait for you in Review.`],
              ].map(([title, body], n) => (
                <li key={title} className="flex gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-pill border-2 border-ink bg-yellow font-display text-lg font-black">
                    {n + 1}
                  </span>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-extrabold caps">{title}</span>
                    <span className="text-sm font-medium">{body}</span>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </PageBody>
    </>
  );
}
