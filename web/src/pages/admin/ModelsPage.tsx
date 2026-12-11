import { zodResolver } from '@hookform/resolvers/zod';
import {
  DOC_TYPES,
  DOC_TYPE_LABEL,
  formatBytes,
  modelSettings,
  qk,
  type DocType,
  type ModelsResponse,
} from '@dam/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { AdminBody, AdminHeader } from '@/components/layout/admin-layout';
import { Button } from '@/components/ui/button';
import { Card, Eyebrow } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Field, Input, Select } from '@/components/ui/input';
import { Pill } from '@/components/ui/pill';
import { ProgressBar } from '@/components/ui/progress';
import { EmptyState, QueryBoundary, Skeleton } from '@/components/ui/states';
import { api } from '@/lib/api';
import { ToggleField, useNotify } from './admin-kit';

type ModelRow = ModelsResponse['available'][number];

/** The plain qwen3-vl tag is the Thinking variant; the worker needs the -instruct tag (CLAUDE.md). */
function thinkingWarning(name: string | null | undefined) {
  return name && /qwen3-vl/i.test(name) && !/instruct/i.test(name)
    ? 'This tag is the Thinking variant. Use the -instruct tag, e.g. qwen3-vl:8b-instruct.'
    : undefined;
}

export function ModelsPage() {
  const models = useQuery({ queryKey: qk.admin.models, queryFn: () => api.admin.models.get() });
  return (
    <AdminBody>
      <AdminHeader
        section="Models"
        title="The reading engine"
        intro="Ollama runs on this server only. Pick the model that reads documents and the thresholds that decide green, yellow and red."
      />
      <QueryBoundary
        query={models}
        loading={
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Skeleton className="h-48" />
            <Skeleton className="h-48" />
          </div>
        }
      >
        {(data) => (
          <>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <StatusCard data={data} />
              <ModelsList rows={data.available} />
            </div>
            <SettingsForm data={data} />
            <TestCard />
          </>
        )}
      </QueryBoundary>
    </AdminBody>
  );
}

function StatusCard({ data }: { data: ModelsResponse }) {
  const used = data.vram_used_bytes;
  const total = data.vram_total_bytes;
  return (
    <Card shadow={data.ollama_ok ? 'blue' : 'pink'} className="flex flex-col gap-4">
      <Eyebrow className="text-ink">Ollama · 127.0.0.1:11434</Eyebrow>
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-display text-[32px] leading-[0.92] font-black sm:text-[40px]">
          {data.ollama_ok ? 'Running' : 'Not reachable'}
        </span>
        <Pill tone={data.ollama_ok ? 'blue' : 'pink'}>{data.ollama_ok ? 'OK' : 'Down'}</Pill>
      </div>
      {!data.ollama_ok ? (
        <p className="m-0 text-sm font-semibold">
          New uploads wait in the queue until Ollama answers. Check the Ollama service on the server.
        </p>
      ) : null}
      <div className="flex flex-col gap-2">
        <span className="text-xs font-extrabold caps">Graphics memory (VRAM)</span>
        {used !== null && total !== null ? (
          <>
            <ProgressBar value={used} max={total} label="VRAM in use" />
            <span className="text-sm font-semibold">
              {formatBytes(used)} of {formatBytes(total)} in use
            </span>
          </>
        ) : (
          <span className="text-sm font-semibold text-fg2">Not reported</span>
        )}
      </div>
    </Card>
  );
}

function ModelsList({ rows }: { rows: ModelRow[] }) {
  const columns = useMemo<Column<ModelRow>[]>(
    () => [
      { id: 'name', header: 'Model', rowHeader: true, mono: true, cell: (m) => m.name },
      { id: 'size', header: 'Size', align: 'right', cell: (m) => formatBytes(m.size_bytes) },
      {
        id: 'loaded',
        header: 'In memory',
        cell: (m) => (m.loaded ? <Pill tone="blue">Loaded</Pill> : <Pill tone="muted">Not loaded</Pill>),
      },
    ],
    [],
  );
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-[28px]">Available models</h2>
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(m) => m.name}
        caption="Models installed in Ollama"
        minWidth={420}
        empty={
          <EmptyState title="No models installed">
            Install qwen3-vl:8b-instruct from the USB bundle with the install script, then reload this page.
          </EmptyState>
        }
      />
    </div>
  );
}

/** SPEC thresholds: yellow must not be above snap. */
const settingsSchema = modelSettings.refine((v) => v.fuzzy_yellow <= v.fuzzy_snap, {
  path: ['fuzzy_yellow'],
  message: 'Must be at or below the snap score',
});

function SettingsForm({ data }: { data: ModelsResponse }) {
  const qc = useQueryClient();
  const notify = useNotify();
  const names = data.available.map((m) => m.name);
  const withCurrent = (n: string | null) => (n && !names.includes(n) ? [n, ...names] : names);
  const form = useForm({
    resolver: zodResolver(settingsSchema),
    defaultValues: data.settings,
  });
  const { errors, isDirty } = form.formState;
  const save = useMutation({
    mutationFn: api.admin.models.update,
    onSuccess: (res) => {
      qc.setQueryData(qk.admin.models, res);
      form.reset(res.settings);
      notify.ok('Model settings saved. New jobs use them at once.');
    },
    onError: notify.fail,
  });
  const primary = form.watch('primary_model');

  return (
    <Card shadow="ink" className="flex flex-col gap-5">
      <h2 className="text-[28px]">Settings</h2>
      <form className="flex flex-col gap-5" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Primary model" hint={thinkingWarning(primary) ?? 'Reads every page (passes 2 and 3).'} error={errors.primary_model?.message}>
            {(p) => (
              <Select {...p} {...form.register('primary_model')}>
                {withCurrent(data.settings.primary_model).map((n) => (
                  <option key={n} value={n}>
                    {n}
                    {names.includes(n) ? '' : ' (not installed)'}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Fast model" hint="Optional quick first read for clean printed pages." error={errors.fast_model?.message}>
            {(p) => (
              <Select {...p} {...form.register('fast_model', { setValueAs: (v: string | null) => (v ? v : null) })}>
                <option value="">None</option>
                {withCurrent(data.settings.fast_model).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <Controller
          control={form.control}
          name="fast_lane_enabled"
          render={({ field }) => (
            <ToggleField
              label="Fast lane on"
              checked={field.value}
              onChange={field.onChange}
              hint="When on, clean printed pages go through the fast model first; anything unsure still goes to the primary model."
            />
          )}
        />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Field label="Snap score (0–100)" hint="A name at or above this snaps to the parties list. SPEC: 85." error={errors.fuzzy_snap?.message}>
            {(p) => <Input {...p} type="number" min={0} max={100} step={1} {...form.register('fuzzy_snap', { valueAsNumber: true })} />}
          </Field>
          <Field label="Yellow from (0–100)" hint="Below this a name is red. SPEC: 70." error={errors.fuzzy_yellow?.message}>
            {(p) => <Input {...p} type="number" min={0} max={100} step={1} {...form.register('fuzzy_yellow', { valueAsNumber: true })} />}
          </Field>
          <Field label="Totals tolerance (Rs)" hint="Allowed difference in the totals check. SPEC: 1." error={errors.total_tolerance?.message}>
            {(p) => <Input {...p} inputMode="decimal" {...form.register('total_tolerance')} />}
          </Field>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant="primary" loading={save.isPending} disabled={!isDirty}>
            Save settings
          </Button>
          <Button disabled={!isDirty || save.isPending} onClick={() => form.reset(data.settings)}>
            Undo changes
          </Button>
        </div>
      </form>
    </Card>
  );
}

function TestCard() {
  const notify = useNotify();
  const [file, setFile] = useState<File | null>(null);
  const [docType, setDocType] = useState<DocType>('purchase_invoice');
  const test = useMutation({
    mutationFn: (f: File) => {
      const form = new FormData();
      form.append('file', f);
      form.append('doc_type', docType);
      return api.admin.models.test(form);
    },
    onError: notify.fail,
  });

  return (
    <Card shadow="yellow" className="flex flex-col gap-4">
      <h2 className="text-[28px]">Test on a sample image</h2>
      <p className="m-0 text-base font-medium">
        Runs the primary model on one page without saving anything, so you can compare models and prompts.
      </p>
      <form
        className="grid grid-cols-1 items-end gap-4 md:grid-cols-[1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          if (file) test.mutate(file);
        }}
      >
        <Field label="Image or PDF">
          {(p) => (
            <Input
              {...p}
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              className="py-2 file:mr-3 file:cursor-pointer file:rounded-pill file:border-2 file:border-ink file:bg-white file:px-3 file:py-1 file:text-xs file:font-extrabold file:uppercase"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          )}
        </Field>
        <Field label="Document type">
          {(p) => (
            <Select {...p} value={docType} onChange={(e) => setDocType(e.target.value as DocType)}>
              {DOC_TYPES.map((t) => (
                <option key={t} value={t}>
                  {DOC_TYPE_LABEL[t]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Button type="submit" variant="primary" disabled={!file} loading={test.isPending}>
          <FlaskConical className="size-4" aria-hidden />
          Run test
        </Button>
      </form>
      {test.isPending ? (
        <p role="status" className="m-0 text-sm font-bold">
          Reading the page; this takes up to 20 seconds…
        </p>
      ) : null}
      {test.data ? (
        <div className="flex flex-col gap-3" role="status">
          <div className="flex flex-wrap gap-2.5">
            <Pill tone="white" size="lg">
              Model <span className="font-mono normal-case">{test.data.model}</span>
            </Pill>
            <Pill tone="yellow" size="lg">
              {Math.round(test.data.elapsed_ms).toLocaleString('en-IN')} ms
            </Pill>
          </div>
          <pre className="m-0 max-h-[480px] overflow-auto rounded-md border-2 border-ink bg-white p-4 font-mono text-sm leading-[1.45] whitespace-pre-wrap break-words">
            {JSON.stringify(test.data.result, null, 2)}
          </pre>
        </div>
      ) : null}
    </Card>
  );
}
