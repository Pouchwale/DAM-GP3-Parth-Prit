import { DOC_TYPE_LABEL, qk, type Template } from '@dam/shared';
import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AdminBody, AdminHeader } from '@/components/layout/admin-layout';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Pill } from '@/components/ui/pill';
import { EmptyState, QueryBoundary } from '@/components/ui/states';
import { api } from '@/lib/api';
import { TableSkeleton } from './admin-kit';
import { TemplateEditor } from './template-editor';

export function TemplatesPage() {
  const templates = useQuery({ queryKey: qk.admin.templates, queryFn: () => api.admin.templates.list() });
  /** undefined = closed, null = new template, a Template = editing it. */
  const [editing, setEditing] = useState<Template | null | undefined>(undefined);

  const columns = useMemo<Column<Template>[]>(
    () => [
      { id: 'name', header: 'Name', width: '26%', rowHeader: true, cell: (t) => t.name },
      { id: 'type', header: 'Document type', width: '18%', cell: (t) => DOC_TYPE_LABEL[t.doc_type] },
      { id: 'gstin', header: 'Vendor GSTIN', width: '20%', mono: true, cell: (t) => t.vendor_gstin ?? '—' },
      {
        id: 'printed',
        header: 'Layout',
        width: '13%',
        cell: (t) => (t.is_printed ? <Pill tone="white">Printed</Pill> : <Pill tone="yellow">Handwritten</Pill>),
      },
      { id: 'boxes', header: 'Field boxes', width: '11%', align: 'right', cell: (t) => Object.keys(t.field_boxes).length },
      {
        id: 'actions',
        header: 'Actions',
        width: '12%',
        cell: (t) => (
          <Button size="sm" onClick={() => setEditing(t)} aria-label={`Edit template ${t.name}`}>
            <Pencil className="size-3.5" aria-hidden />
            Edit
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <AdminBody>
      <AdminHeader
        section="Templates"
        title="Known vendor layouts"
        intro="A template tells the reader where each field sits on a vendor's invoice, as boxes on a sample page. Documents from that GSTIN use it for crops and zoom."
        actions={
          <Button variant="primary" size="lg" onClick={() => setEditing(null)}>
            <Plus className="size-4" aria-hidden />
            Add template
          </Button>
        }
      />
      <QueryBoundary query={templates} loading={<TableSkeleton />}>
        {(data) => (
          <DataTable
            rows={data.items}
            columns={columns}
            rowKey={(t) => t.id}
            caption="Templates"
            minWidth={820}
            empty={
              <EmptyState
                title="No templates yet"
                action={
                  <Button variant="primary" onClick={() => setEditing(null)}>
                    Add template
                  </Button>
                }
              >
                Documents are read without one; add a template for vendors whose fields are often missed.
              </EmptyState>
            }
          />
        )}
      </QueryBoundary>
      {editing !== undefined ? <TemplateEditor template={editing} onClose={() => setEditing(undefined)} /> : null}
    </AdminBody>
  );
}
