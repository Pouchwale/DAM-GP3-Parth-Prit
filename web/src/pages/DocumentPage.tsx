import {
  DOC_TYPE_LABEL,
  fieldLabel,
  displayFieldValue,
  formatDate,
  formatDateTime,
  formatMoney,
  qk,
  type DocumentDetail,
  type DocumentLink,
  type DocumentSummary,
} from '@dam/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, Link2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { StatusBadge } from '@/components/document/badges';
import { docTitle } from '@/components/document/doc-title';
import { DownloadOriginalButton, FullTextButton, ReprocessButton } from '@/components/document/document-actions';
import { DocumentViewer } from '@/components/document/document-viewer';
import { FieldList } from '@/components/document/field-list';
import { LineItemsTable } from '@/components/document/line-items-table';
import { PageBand, PageBody } from '@/components/layout/page-band';
import { Button } from '@/components/ui/button';
import { Card, Eyebrow } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/input';
import { Pill } from '@/components/ui/pill';
import { EmptyState, ErrorState, errorMessage, Skeleton, Spinner } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useDebounced } from '@/lib/hooks';

const LINK_METHOD: Record<DocumentLink['method'], string> = {
  written_reference: 'Written on the challan',
  po_match: 'Same PO number',
  manual: 'Linked by hand',
};

function LinksCard({ doc }: { doc: DocumentDetail }) {
  return (
    <Card shadow="blue" className="flex flex-col gap-4">
      <Eyebrow>{doc.doc_type === 'delivery_challan' ? 'Invoice for this challan' : 'Linked challans'}</Eyebrow>
      {doc.links.length ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {doc.links.map((l) => (
            <li key={l.document_id} className="flex flex-wrap items-center gap-2.5">
              <Link to={`/documents/${l.document_id}`} className="font-bold">
                {DOC_TYPE_LABEL[l.doc_type]} {l.number ?? `#${l.document_id}`}
              </Link>
              <span className="text-sm font-semibold text-fg2">{formatDate(l.date)}</span>
              <Pill tone="white" size="sm">{LINK_METHOD[l.method]}</Pill>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-sm font-semibold text-fg2">Nothing linked yet.</p>
      )}
      {doc.qty_compare.length ? <QtyCompare rows={doc.qty_compare} /> : null}
    </Card>
  );
}

function QtyCompare({ rows }: { rows: DocumentDetail['qty_compare'] }) {
  const columns: Column<DocumentDetail['qty_compare'][number]>[] = [
    { id: 'item', header: 'Item', rowHeader: true, cell: (r) => r.description },
    { id: 'inv', header: 'Invoiced', align: 'right', cell: (r) => `${formatMoney(r.invoice_qty)} ${r.unit ?? ''}`.trim() },
    { id: 'ch', header: 'Delivered', align: 'right', cell: (r) => `${formatMoney(r.challan_qty)} ${r.unit ?? ''}`.trim() },
    {
      id: 'short',
      header: 'Short',
      align: 'right',
      cell: (r) =>
        r.shortfall && Number(r.shortfall) !== 0 ? <Pill tone="pink" size="sm">{formatMoney(r.shortfall)}</Pill> : <span>—</span>,
    },
  ];
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xl">Quantity check</h3>
      <DataTable rows={rows} columns={columns} rowKey={(r) => r.description} caption="Invoiced and delivered quantities" minWidth={420} />
    </div>
  );
}

/** Search for the invoice (or challan) to link by hand, then link it. */
function LinkDialog({ doc, open, onOpenChange }: { doc: DocumentDetail; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [q, setQ] = useState('');
  const query = useDebounced(q.trim(), 300);
  const toast = useToast();
  const queryClient = useQueryClient();
  const target = doc.doc_type === 'delivery_challan' ? 'purchase_invoice' : 'delivery_challan';
  const params = { q: query, type: target, page_size: 10 } as const;
  const results = useQuery({
    queryKey: qk.search(params),
    queryFn: ({ signal }) => api.search(params, signal),
    enabled: open && query.length >= 2,
  });
  const link = useMutation({
    mutationFn: (to: DocumentSummary) => api.documents.link(doc.id, to.id),
    onSuccess: (updated) => {
      queryClient.setQueryData(qk.document(doc.id), updated);
      void queryClient.invalidateQueries({ queryKey: qk.searchAll });
      toast('Linked.');
      onOpenChange(false);
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Link manually"
      description={`Find the ${DOC_TYPE_LABEL[target].toLowerCase()} by its number, vendor or PO.`}
    >
      <Field label="Search">{(p) => <Input {...p} autoFocus value={q} onChange={(e) => setQ(e.target.value)} />}</Field>
      {query.length < 2 ? (
        <p className="m-0 text-sm font-semibold text-fg2">Type at least two characters.</p>
      ) : results.isPending ? (
        <Spinner />
      ) : results.error || !results.data ? (
        <ErrorState error={results.error} onRetry={() => void results.refetch()} />
      ) : results.data.items.length === 0 ? (
        <p className="m-0 text-sm font-semibold">No match.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {results.data.items.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 rounded-md border-2 border-ink p-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-bold">{d.party_name ?? 'Unknown party'}</span>
                <span className="text-sm font-semibold text-fg2">
                  {d.number ?? '—'} · {formatDate(d.date)} · Rs {formatMoney(d.grand_total)}
                </span>
              </div>
              <Button size="sm" variant="primary" loading={link.isPending && link.variables?.id === d.id} onClick={() => link.mutate(d)}>
                Link
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

function History({ doc }: { doc: DocumentDetail }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="history">
      <h2 id="history" className="text-2xl">History</h2>
      <ol className="m-0 flex list-none flex-col gap-2.5 p-0 text-sm">
        <li className="font-semibold">
          <span className="font-bold">{formatDateTime(doc.uploaded_at)}</span> · Uploaded by {doc.uploaded_by}
          {doc.original_filename ? ` (${doc.original_filename})` : ''}
        </li>
        {doc.corrections.map((c, i) => (
          <li key={i} className="font-semibold">
            <span className="font-bold">{formatDateTime(c.at)}</span> · {c.user} changed {fieldLabel(c.field, doc.doc_type)} from “
            {displayFieldValue(c.field, c.old_value)}” to “{displayFieldValue(c.field, c.new_value)}”
          </li>
        ))}
        {doc.completed_at ? (
          <li className="font-semibold">
            <span className="font-bold">{formatDateTime(doc.completed_at)}</span> · Marked complete
          </li>
        ) : null}
      </ol>
    </section>
  );
}

function DocumentView({ doc }: { doc: DocumentDetail }) {
  const { can } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [linkOpen, setLinkOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const remove = useMutation({
    mutationFn: () => api.documents.remove(doc.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.searchAll });
      void queryClient.invalidateQueries({ queryKey: qk.stats });
      void queryClient.invalidateQueries({ queryKey: qk.review });
      toast('Document deleted.');
      navigate('/search', { replace: true });
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  const title = docTitle(doc);
  const canLink = can('link') && (doc.doc_type === 'delivery_challan' || doc.doc_type === 'purchase_invoice');
  const reading = doc.status === 'queued' || doc.status === 'processing';

  return (
    <>
      <PageBand
        tone="yellow"
        size="compact"
        eyebrow={[DOC_TYPE_LABEL[doc.doc_type], doc.company?.name, doc.department].filter(Boolean).join(' · ')}
        title={title}
        aside={
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={doc.status} size="lg" />
            {doc.status === 'needs_review' && can('review') ? (
              <Button asChild variant="primary">
                <Link to={`/review/${doc.id}`}>
                  <ClipboardCheck className="size-4" aria-hidden />
                  Review
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />
      <PageBody>
        {doc.status === 'failed' ? (
          <ErrorState error={new Error(doc.error ?? 'Reading failed.')} />
        ) : reading ? (
          <Card surface="yellow" shadow="inkSm">
            <p className="m-0 text-base font-bold">Still being read. This page updates by itself when the worker finishes.</p>
          </Card>
        ) : null}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
            <DocumentViewer imagePath={doc.image_url} pages={doc.pages} alt={`Scan of ${title}`} />
            <div className="flex flex-wrap gap-2.5">
              <FullTextButton doc={doc} />
              <DownloadOriginalButton doc={doc} />
              <ReprocessButton doc={doc} />
              {canLink ? (
                <Button size="sm" onClick={() => setLinkOpen(true)}>
                  <Link2 className="size-4" aria-hidden />
                  Link manually
                </Button>
              ) : null}
              {can('delete') ? (
                <Button size="sm" variant="danger" onClick={() => setDeleteOpen(true)}>
                  <Trash2 className="size-4" aria-hidden />
                  Delete
                </Button>
              ) : null}
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-8">
            <section className="flex flex-col gap-3" aria-labelledby="fields">
              <h2 id="fields" className="text-2xl">Fields</h2>
              <FieldList fields={doc.fields} docType={doc.doc_type} />
            </section>
            {doc.doc_type !== 'gst_document' ? <LinksCard doc={doc} /> : null}
            <History doc={doc} />
          </div>
        </div>
        <section className="flex flex-col gap-3" aria-labelledby="lines">
          <h2 id="lines" className="text-2xl">Line items</h2>
          <LineItemsTable items={doc.line_items} />
        </section>
      </PageBody>
      {canLink ? <LinkDialog doc={doc} open={linkOpen} onOpenChange={setLinkOpen} /> : null}
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this document?"
        body="It disappears from search and the review queue. The file stays on disk and the delete is recorded in the audit log."
        confirmLabel="Delete"
        danger
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </>
  );
}

export function DocumentPage() {
  const id = Number(useParams().id);
  const doc = useQuery({
    queryKey: qk.document(id),
    queryFn: ({ signal }) => api.documents.get(id, signal),
    enabled: Number.isInteger(id) && id > 0,
    refetchInterval: (q) => (q.state.data?.status === 'queued' || q.state.data?.status === 'processing' ? 3_000 : false),
  });
  if (!Number.isInteger(id) || id <= 0) {
    return (
      <PageBody>
        <EmptyState title="No such document" />
      </PageBody>
    );
  }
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
  return <DocumentView doc={doc.data} />;
}
