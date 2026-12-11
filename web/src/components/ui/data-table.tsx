import { createColumnHelper, flexRender, tableFeatures, useTable, type RowData } from '@tanstack/react-table';
import { useMemo, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Per-column layout hints, typed through TanStack Table v9's columnMeta slot. */
interface ColumnMeta {
  align?: 'left' | 'right';
  width?: string;
  /** Render this column's cells as <th scope="row"> (the row's name). */
  rowHeader?: boolean;
  mono?: boolean;
}

const features = tableFeatures({ columnMeta: {} as ColumnMeta });

export interface Column<T extends RowData> extends ColumnMeta {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
}

interface DataTableProps<T extends RowData> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  caption?: string;
  /** Table scrolls sideways inside its frame below this width (phones). */
  minWidth?: number;
  empty?: ReactNode;
  className?: string;
  rowClassName?: (row: T) => string | undefined;
}

/**
 * The brand table from the mockups: ink frame, yellow caps header, ink row rules, scrolls sideways
 * on phones. Server-side data: paging and filtering happen in the API, so this only renders.
 */
export function DataTable<T extends RowData>({ rows, columns, rowKey, caption, minWidth = 720, empty, className, rowClassName }: DataTableProps<T>) {
  const defs = useMemo(() => {
    const helper = createColumnHelper<typeof features, T>();
    return columns.map((c) =>
      helper.display({
        id: c.id,
        header: () => c.header,
        cell: (ctx) => c.cell(ctx.row.original),
        meta: { align: c.align, width: c.width, rowHeader: c.rowHeader, mono: c.mono },
      }),
    );
  }, [columns]);

  const table = useTable({
    features,
    columns: defs,
    data: rows,
    getRowId: (row: T) => String(rowKey(row)),
  });

  if (rows.length === 0 && empty) return <>{empty}</>;

  return (
    <div className={cn('overflow-x-auto rounded-md border-2 border-ink', className)}>
      <table className="w-full border-separate border-spacing-0 text-sm font-semibold" style={{ minWidth }}>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id}>
              {hg.headers.map((h) => {
                const meta = h.column.columnDef.meta;
                return (
                  <th
                    key={h.id}
                    scope="col"
                    style={meta?.width ? { width: meta.width } : undefined}
                    className={cn(
                      'border-b-2 border-ink bg-yellow px-4 py-3 text-xs font-extrabold caps',
                      meta?.align === 'right' ? 'text-right' : 'text-left',
                    )}
                  >
                    {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row, i, all) => (
            <tr key={row.id} className={rowClassName?.(row.original)}>
              {row.getAllCells().map((cell) => {
                const meta = cell.column.columnDef.meta;
                const Tag = meta?.rowHeader ? 'th' : 'td';
                return (
                  <Tag
                    key={cell.id}
                    scope={meta?.rowHeader ? 'row' : undefined}
                    className={cn(
                      'px-4 py-3 align-middle',
                      i < all.length - 1 && 'border-b-2 border-ink',
                      meta?.align === 'right' ? 'text-right tabular-nums' : 'text-left',
                      meta?.rowHeader && 'font-bold',
                      meta?.mono && 'font-mono',
                    )}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </Tag>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
