import { DOC_TYPE_LABEL, formatDate, formatMoney, type DocumentSummary } from '@dam/shared';
import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Pill } from '@/components/ui/pill';
import { useAuth } from '@/lib/auth';
import { AuthedImage } from './authed-image';
import { Snippet } from './snippet';
import { StatusBadge } from './badges';

/** Where a row opens: the review screen while fields wait for a person, otherwise the document. */
export function documentHref(d: Pick<DocumentSummary, 'id' | 'status'>, canReview: boolean) {
  return d.status === 'needs_review' && canReview ? `/review/${d.id}` : `/documents/${d.id}`;
}

function LinkedOrStatus({ d }: { d: DocumentSummary }) {
  const link = d.linked[0];
  if (d.status === 'complete' && d.doc_type === 'delivery_challan' && link) {
    return <Pill tone="blue">Linked to inv {link.number ?? `#${link.document_id}`}</Pill>;
  }
  return <StatusBadge status={d.status} flagCounts={d.flag_counts} />;
}

interface DocumentsTableProps {
  rows: DocumentSummary[];
  caption: string;
  withThumbs?: boolean;
  empty?: ReactNode;
}

/** Recent uploads, search results and the review queue share this table. */
export function DocumentsTable({ rows, caption, withThumbs, empty }: DocumentsTableProps) {
  const { can } = useAuth();
  const canReview = can('review');
  const columns = useMemo<Column<DocumentSummary>[]>(() => {
    const cols: Column<DocumentSummary>[] = [];
    if (withThumbs) {
      cols.push({
        id: 'thumb',
        header: <span className="sr-only">Thumbnail</span>,
        width: '72px',
        cell: (d) => (
          <AuthedImage path={d.thumb_url} alt="" className="h-14 w-11 rounded-sm border-2 border-ink object-cover" />
        ),
      });
    }
    cols.push(
      { id: 'type', header: 'Type', width: '14%', cell: (d) => DOC_TYPE_LABEL[d.doc_type] },
      {
        id: 'party',
        header: 'Party',
        width: withThumbs ? '30%' : '24%',
        cell: (d) => (
          <div className="flex flex-col gap-1">
            <Link to={documentHref(d, canReview)} className="font-bold">
              {d.party_name ?? (d.status === 'queued' || d.status === 'processing' ? 'Reading…' : 'Unknown party')}
            </Link>
            {d.snippet ? <Snippet html={d.snippet} /> : null}
          </div>
        ),
      },
      { id: 'number', header: 'Number', width: '14%', cell: (d) => d.number ?? '—' },
      { id: 'date', header: 'Date', width: '12%', cell: (d) => formatDate(d.date) },
      { id: 'total', header: 'Total (Rs)', width: '14%', align: 'right', cell: (d) => formatMoney(d.grand_total) },
      { id: 'status', header: 'Status', width: '22%', cell: (d) => <LinkedOrStatus d={d} /> },
    );
    return cols;
  }, [withThumbs, canReview]);

  return <DataTable rows={rows} columns={columns} rowKey={(d) => d.id} caption={caption} minWidth={withThumbs ? 960 : 900} empty={empty} />;
}
