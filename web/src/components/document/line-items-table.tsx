import { formatMoney, type LineItem } from '@dam/shared';
import { DataTable, type Column } from '@/components/ui/data-table';

const columns: Column<LineItem>[] = [
  { id: 'no', header: '#', width: '48px', cell: (l) => l.line_no },
  { id: 'desc', header: 'Description', cell: (l) => l.description ?? '—', rowHeader: true },
  { id: 'hsn', header: 'HSN', cell: (l) => l.hsn ?? '—', mono: true },
  { id: 'qty', header: 'Qty', align: 'right', cell: (l) => (l.qty ? `${formatMoney(l.qty)} ${l.unit ?? ''}`.trim() : '—') },
  { id: 'rate', header: 'Rate', align: 'right', cell: (l) => formatMoney(l.rate) },
  { id: 'amount', header: 'Amount', align: 'right', cell: (l) => formatMoney(l.amount) },
];

export function LineItemsTable({ items }: { items: LineItem[] }) {
  return (
    <DataTable
      rows={items}
      columns={columns}
      rowKey={(l) => l.line_no}
      caption="Line items"
      minWidth={640}
      empty={<p className="m-0 text-base font-semibold text-fg2">No line items were read.</p>}
    />
  );
}
