import { zodResolver } from '@hookform/resolvers/zod';
import {
  PARTY_KINDS,
  checkGstin,
  formatCount,
  partyInput,
  partyKind,
  qk,
  type Party,
  type PartyKind,
} from '@dam/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GitMerge, Pencil, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AdminBody, AdminHeader } from '@/components/layout/admin-layout';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { Pill } from '@/components/ui/pill';
import { EmptyState, ErrorState, Spinner } from '@/components/ui/states';
import { api } from '@/lib/api';
import { useDebounced } from '@/lib/hooks';
import { TableSkeleton, useNotify } from './admin-kit';

const KIND_LABEL: Record<PartyKind, string> = { vendor: 'Vendor', customer: 'Customer', transporter: 'Transporter' };

export function PartiesPage() {
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<PartyKind | ''>('');
  const debounced = useDebounced(q.trim());
  const parties = useQuery({
    queryKey: qk.parties(debounced, kind),
    queryFn: () => api.parties.list({ q: debounced || undefined, kind: kind || undefined }),
    placeholderData: keepPreviousData,
  });
  const [editing, setEditing] = useState<Party | null | undefined>(undefined);
  const [merging, setMerging] = useState<Party | null>(null);

  const columns = useMemo<Column<Party>[]>(
    () => [
      { id: 'name', header: 'Name', width: '26%', rowHeader: true, cell: (p) => p.name },
      { id: 'kind', header: 'Kind', width: '11%', cell: (p) => KIND_LABEL[p.kind] },
      { id: 'gstin', header: 'GSTIN', width: '18%', mono: true, cell: (p) => p.gstin ?? '—' },
      {
        id: 'aliases',
        header: 'Aliases',
        width: '23%',
        cell: (p) =>
          p.aliases.length ? (
            <span className="flex flex-wrap gap-1.5">
              {p.aliases.map((a) => (
                <Pill key={a} size="sm" className="normal-case tracking-normal">
                  {a}
                </Pill>
              ))}
            </span>
          ) : (
            '—'
          ),
      },
      { id: 'docs', header: 'Documents', width: '9%', align: 'right', cell: (p) => formatCount(p.document_count) },
      {
        id: 'actions',
        header: 'Actions',
        width: '13%',
        cell: (p) => (
          <div className="flex w-max gap-2">
            <Button size="sm" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}>
              <Pencil className="size-3.5" aria-hidden />
              Edit
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setMerging(p)} aria-label={`Merge ${p.name} into another party`}>
              <GitMerge className="size-3.5" aria-hidden />
              Merge
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <AdminBody>
      <AdminHeader
        section="Parties"
        title="Vendors and customers"
        intro="The master list names snap to while reading. Aliases catch the other ways a name is written, e.g. “Shikha Trd. Co.”."
        actions={
          <Button variant="primary" size="lg" onClick={() => setEditing(null)}>
            <Plus className="size-4" aria-hidden />
            Add party
          </Button>
        }
      />
      <div className="flex flex-wrap items-end gap-4">
        <Field label="Search" className="flex-[1_1_280px]">
          {(p) => (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2" aria-hidden />
              <Input {...p} type="search" className="pl-10" placeholder="Name, alias or GSTIN" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          )}
        </Field>
        <Field label="Kind" className="w-full sm:w-56">
          {(p) => (
            <Select {...p} value={kind} onChange={(e) => setKind(e.target.value as PartyKind | '')}>
              <option value="">All kinds</option>
              {PARTY_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      {parties.isPending ? (
        <TableSkeleton />
      ) : parties.error && !parties.data ? (
        <ErrorState error={parties.error} onRetry={() => void parties.refetch()} />
      ) : (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-sm font-bold text-fg2" aria-live="polite">
            {formatCount(parties.data?.total ?? 0)} part{parties.data?.total === 1 ? 'y' : 'ies'}
            {parties.isFetching ? ' · updating…' : ''}
          </p>
          <DataTable
            rows={parties.data?.items ?? []}
            columns={columns}
            rowKey={(p) => p.id}
            caption="Parties"
            minWidth={900}
            empty={
              <EmptyState title={debounced || kind ? 'No party matches' : 'No parties yet'}>
                {debounced || kind ? 'Try another name, or clear the kind filter.' : 'Add your regular vendors and customers so names snap to them.'}
              </EmptyState>
            }
          />
        </div>
      )}

      {editing !== undefined ? <PartyDialog party={editing} onClose={() => setEditing(undefined)} /> : null}
      {merging ? <MergeDialog from={merging} onClose={() => setMerging(null)} /> : null}
    </AdminBody>
  );
}

/** Form shape: aliases are typed as comma-separated text and turned into partyInput on save. */
const partyForm = z.object({
  kind: partyKind,
  name: z.string().trim().min(1, 'Enter a name'),
  gstin: z
    .string()
    .trim()
    .refine((v) => {
      if (v === '') return true;
      return checkGstin(v).ok;
    }, 'GSTIN does not pass the check; see the hint'),
  aliases: z.string(),
});

function PartyDialog({ party, onClose }: { party: Party | null; onClose: () => void }) {
  const qc = useQueryClient();
  const notify = useNotify();
  const form = useForm({
    resolver: zodResolver(partyForm),
    defaultValues: {
      kind: party?.kind ?? ('vendor' as PartyKind),
      name: party?.name ?? '',
      gstin: party?.gstin ?? '',
      aliases: party?.aliases.join(', ') ?? '',
    },
  });
  const { errors } = form.formState;
  const gstin = form.watch('gstin').trim();
  const gstinCheck = gstin ? checkGstin(gstin) : null;

  const save = useMutation({
    mutationFn: (v: z.output<typeof partyForm>) => {
      const body = partyInput.parse({
        kind: v.kind,
        name: v.name,
        gstin: v.gstin === '' ? null : v.gstin.replace(/[\s-]/g, ''),
        aliases: [...new Set(v.aliases.split(',').map((a) => a.trim()).filter(Boolean))],
      });
      return party ? api.admin.parties.update(party.id, body) : api.admin.parties.create(body);
    },
    onSuccess: (p) => {
      notify.ok(`${p.name} saved.`);
      void qc.invalidateQueries({ queryKey: qk.partiesAll });
      onClose();
    },
    onError: notify.fail,
  });

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={party ? 'Edit party' : 'Add party'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="party-form" loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form id="party-form" className="flex flex-col gap-4" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
        <Field label="Kind" error={errors.kind?.message}>
          {(p) => (
            <Select {...p} {...form.register('kind')}>
              {PARTY_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Name" hint="As printed on their invoices" error={errors.name?.message}>
          {(p) => <Input {...p} {...form.register('name')} />}
        </Field>
        <Field
          label="GSTIN"
          error={errors.gstin?.message}
          hint={gstinCheck ? (gstinCheck.ok ? 'GSTIN looks right.' : gstinCheck.reason) : 'Optional'}
        >
          {(p) => <Input {...p} className="font-mono uppercase" spellCheck={false} maxLength={20} {...form.register('gstin')} />}
        </Field>
        <Field label="Aliases" hint="Other spellings, separated by commas" error={errors.aliases?.message}>
          {(p) => <Input {...p} {...form.register('aliases')} />}
        </Field>
      </form>
    </Dialog>
  );
}

function MergeDialog({ from, onClose }: { from: Party; onClose: () => void }) {
  const qc = useQueryClient();
  const notify = useNotify();
  const [q, setQ] = useState('');
  const debounced = useDebounced(q.trim());
  const [into, setInto] = useState<Party | null>(null);
  const [confirm, setConfirm] = useState(false);
  const candidates = useQuery({
    queryKey: qk.parties(debounced, from.kind),
    queryFn: () => api.parties.list({ q: debounced || undefined, kind: from.kind }),
    placeholderData: keepPreviousData,
  });
  const options = (candidates.data?.items ?? []).filter((p) => p.id !== from.id);

  const merge = useMutation({
    mutationFn: (target: Party) => api.admin.parties.merge(from.id, target.id),
    onSuccess: (p) => {
      notify.ok(`${from.name} merged into ${p.name}.`);
      void qc.invalidateQueries({ queryKey: qk.partiesAll });
      onClose();
    },
    onError: notify.fail,
  });

  return (
    <>
      <Dialog
        open={!confirm}
        onOpenChange={(o) => !o && onClose()}
        title="Merge party"
        description={`Pick the party that ${from.name} is a duplicate of.`}
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" disabled={!into} onClick={() => setConfirm(true)}>
              Merge
            </Button>
          </>
        }
      >
        <Field label={`Search ${KIND_LABEL[from.kind].toLowerCase()}s`}>
          {(p) => <Input {...p} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, alias or GSTIN" />}
        </Field>
        {candidates.isPending ? (
          <Spinner label="Loading parties" />
        ) : candidates.error && !candidates.data ? (
          <ErrorState error={candidates.error} onRetry={() => void candidates.refetch()} />
        ) : options.length === 0 ? (
          <EmptyState title="No other party found">Try another name.</EmptyState>
        ) : (
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="sr-only">Merge into</legend>
            {options.map((p) => (
              <label
                key={p.id}
                className="flex cursor-pointer items-center gap-3 rounded-md border-2 border-ink p-3 has-[:checked]:bg-yellow has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-pink"
              >
                <input type="radio" name="merge-into" className="m-0 size-4 accent-ink" checked={into?.id === p.id} onChange={() => setInto(p)} />
                <span className="flex min-w-0 flex-col">
                  <span className="font-bold">{p.name}</span>
                  <span className="text-sm font-semibold text-fg2">
                    {p.gstin ?? 'No GSTIN'} · {formatCount(p.document_count)} documents
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
      </Dialog>
      <ConfirmDialog
        open={confirm}
        onOpenChange={(o) => !o && setConfirm(false)}
        title="Merge these parties?"
        body={
          into ? (
            <>
              All {formatCount(from.document_count)} documents and the aliases of <strong>{from.name}</strong> move to{' '}
              <strong>{into.name}</strong>. {from.name} is then removed from the list. This cannot be undone.
            </>
          ) : null
        }
        confirmLabel="Merge"
        danger
        loading={merge.isPending}
        onConfirm={() => into && merge.mutate(into)}
      />
    </>
  );
}
