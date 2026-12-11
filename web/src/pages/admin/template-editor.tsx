/** Template editor: form + field boxes as JSON, with a live preview where boxes can also be drawn. */
import {
  DOC_TYPES,
  DOC_TYPE_LABEL,
  FIELD_NAMES,
  checkGstin,
  fieldLabel,
  qk,
  templateInput,
  type DocType,
  type Template,
} from '@dam/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { AuthedImage } from '@/components/document/authed-image';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { api } from '@/lib/api';
import { ToggleField, useNotify } from './admin-kit';

type Box = [number, number, number, number];

const round = (n: number) => Math.round(n * 10000) / 10000;

/** One field per line, its box on that line, so the JSON stays easy to read and edit. */
function formatBoxes(boxes: Record<string, unknown>): string {
  const lines = Object.entries(boxes).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v).replace(/,/g, ', ')}`);
  return lines.length ? `{\n${lines.join(',\n')}\n}` : '{}';
}

function parseJson(text: string): { value: unknown; error?: string } {
  if (text.trim() === '') return { value: {} };
  try {
    return { value: JSON.parse(text) as unknown };
  } catch (err) {
    return { value: undefined, error: `Not valid JSON: ${err instanceof Error ? err.message : String(err)}` };
  }
}

/** Boxes that can be drawn, even when the whole template does not validate yet. */
function drawableBoxes(value: unknown): { name: string; box: Box; ok: boolean }[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  const out: { name: string; box: Box; ok: boolean }[] = [];
  for (const [name, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!Array.isArray(raw) || raw.length !== 4 || !raw.every((n) => typeof n === 'number' && Number.isFinite(n))) continue;
    const [x, y, w, h] = raw as Box;
    const ok = x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1.0001 && y + h <= 1.0001;
    out.push({ name, box: [x, y, w, h], ok });
  }
  return out;
}

export function TemplateEditor({ template, onClose }: { template: Template | null; onClose: () => void }) {
  const qc = useQueryClient();
  const notify = useNotify();
  const [name, setName] = useState(template?.name ?? '');
  const [docType, setDocType] = useState<DocType>(template?.doc_type ?? 'purchase_invoice');
  const [gstin, setGstin] = useState(template?.vendor_gstin ?? '');
  const [printed, setPrinted] = useState(template?.is_printed ?? true);
  const [boxesText, setBoxesText] = useState(() => formatBoxes(template?.field_boxes ?? {}));
  const [drawField, setDrawField] = useState('');
  const [drawError, setDrawError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const listId = useId();

  const json = useMemo(() => parseJson(boxesText), [boxesText]);
  const gstinText = gstin.trim().toUpperCase().replace(/[\s-]/g, '');
  const parsed = useMemo(
    () =>
      templateInput.safeParse({
        name,
        doc_type: docType,
        vendor_gstin: gstinText === '' ? null : gstinText,
        is_printed: printed,
        field_boxes: json.value,
      }),
    [name, docType, gstinText, printed, json.value],
  );
  const issues = parsed.success ? [] : parsed.error.issues;
  const issueFor = (key: string) => issues.filter((i) => i.path[0] === key);
  const nameError = touched ? issueFor('name')[0]?.message : undefined;
  const boxesError =
    json.error ??
    (issueFor('field_boxes').length
      ? issueFor('field_boxes')
          .map((i) => `${i.path.slice(1).join('.') || 'field_boxes'}: ${i.message}`)
          .join('; ')
      : undefined);
  const gstinCheck = gstinText ? checkGstin(gstinText) : null;

  const save = useMutation({
    mutationFn: () => {
      if (!parsed.success) throw new Error('Fix the highlighted fields first.');
      return template ? api.admin.templates.update(template.id, parsed.data) : api.admin.templates.create(parsed.data);
    },
    onSuccess: (t) => {
      notify.ok(`Template ${t.name} saved.`);
      void qc.invalidateQueries({ queryKey: qk.admin.templates });
      onClose();
    },
    onError: notify.fail,
  });

  function addDrawnBox(box: Box) {
    const field = drawField.trim();
    if (!field) {
      setDrawError('Type the field name first, then draw its box.');
      return;
    }
    if (json.error || !json.value || typeof json.value !== 'object' || Array.isArray(json.value)) {
      setDrawError('Fix the JSON before drawing.');
      return;
    }
    setDrawError(null);
    const next = { ...(json.value as Record<string, unknown>), [field]: box.map(round) };
    setBoxesText(formatBoxes(next));
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={template ? 'Edit template' : 'Add template'}
      description="Boxes are [x, y, width, height] as fractions of the page, so they fit any scan size."
      className="max-w-6xl"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={save.isPending}
            onClick={() => {
              setTouched(true);
              if (parsed.success) save.mutate();
            }}
          >
            Save template
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Field label="Name" error={nameError}>
            {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => setTouched(true)} />}
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
            <Field
              label="Vendor GSTIN"
              hint={gstinCheck ? (gstinCheck.ok ? 'GSTIN looks right.' : gstinCheck.reason) : 'Optional; leave empty for a general layout.'}
            >
              {(p) => (
                <Input
                  {...p}
                  className="font-mono uppercase"
                  spellCheck={false}
                  maxLength={20}
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value)}
                />
              )}
            </Field>
          </div>
          <ToggleField
            label="Printed layout"
            checked={printed}
            onChange={setPrinted}
            hint="Off for handwritten or carbon-copy bills; the reader then trusts the boxes less."
          />
          <Field label="Field boxes (JSON)" error={boxesError} hint='e.g. { "invoice_no": [0.62, 0.08, 0.2, 0.04] }'>
            {(p) => (
              <Textarea
                {...p}
                className="min-h-64 font-mono text-sm"
                spellCheck={false}
                value={boxesText}
                onChange={(e) => setBoxesText(e.target.value)}
              />
            )}
          </Field>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Draw a box for field" className="flex-[1_1_220px]" hint="Type or pick a field, then drag on the page." error={drawError ?? undefined}>
              {(p) => (
                <Input {...p} list={listId} spellCheck={false} className="font-mono" value={drawField} onChange={(e) => setDrawField(e.target.value)} />
              )}
            </Field>
            <datalist id={listId}>
              {FIELD_NAMES.map((f) => (
                <option key={f} value={f}>
                  {fieldLabel(f, docType)}
                </option>
              ))}
            </datalist>
          </div>
          <BoxPreview
            sampleUrl={template?.sample_url ?? null}
            boxes={drawableBoxes(json.value)}
            docType={docType}
            onDraw={addDrawnBox}
            highlight={drawField.trim()}
          />
        </div>
      </div>
    </Dialog>
  );
}

function BoxPreview({
  sampleUrl,
  boxes,
  docType,
  onDraw,
  highlight,
}: {
  sampleUrl: string | null;
  boxes: { name: string; box: Box; ok: boolean }[];
  docType: DocType;
  onDraw: (box: Box) => void;
  highlight: string;
}) {
  const overlay = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  const at = (e: PointerEvent<HTMLDivElement>) => {
    const r = overlay.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    };
  };
  const dragBox: Box | null = drag
    ? [Math.min(drag.x0, drag.x1), Math.min(drag.y0, drag.y1), Math.abs(drag.x1 - drag.x0), Math.abs(drag.y1 - drag.y0)]
    : null;

  return (
    <figure className="m-0 flex flex-col gap-2">
      <div className="relative overflow-hidden rounded-md border-2 border-ink bg-white">
        {sampleUrl ? (
          <AuthedImage path={sampleUrl} alt="Sample page of this template" imgClassName="h-auto w-full" className="min-h-64 w-full" />
        ) : (
          <div className="flex aspect-[1/1.414] w-full items-center justify-center p-6 text-center text-sm font-bold text-fg2">
            No sample image stored for this template yet; boxes are shown on a blank A4 page.
          </div>
        )}
        <div
          ref={overlay}
          className="absolute inset-0 cursor-crosshair touch-none"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            const p = at(e);
            setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
          }}
          onPointerMove={(e) => {
            if (!drag) return;
            const p = at(e);
            setDrag({ ...drag, x1: p.x, y1: p.y });
          }}
          onPointerUp={() => {
            if (dragBox && dragBox[2] > 0.005 && dragBox[3] > 0.005) onDraw(dragBox);
            setDrag(null);
          }}
          onPointerCancel={() => setDrag(null)}
        >
          {boxes.map(({ name, box: [x, y, w, h], ok }) => (
            <div
              key={name}
              className={cn(
                'pointer-events-none absolute border-2',
                ok ? 'border-blue' : 'border-dashed border-pink',
                name === highlight && 'border-pink bg-pink/10',
              )}
              style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }}
            >
              <span className="absolute -top-0.5 left-0 -translate-y-full rounded-sm border-2 border-ink bg-yellow px-1 text-[10px] leading-tight font-extrabold whitespace-nowrap caps text-ink">
                {fieldLabel(name, docType)}
                {ok ? '' : ' · out of page'}
              </span>
            </div>
          ))}
          {dragBox ? (
            <div
              className="pointer-events-none absolute border-2 border-dashed border-ink bg-yellow/30"
              style={{
                left: `${dragBox[0] * 100}%`,
                top: `${dragBox[1] * 100}%`,
                width: `${dragBox[2] * 100}%`,
                height: `${dragBox[3] * 100}%`,
              }}
            />
          ) : null}
        </div>
      </div>
      <figcaption className="text-sm font-semibold text-fg2">
        {boxes.length} box{boxes.length === 1 ? '' : 'es'}. Blue: inside the page. Dashed pink: outside the page, fix in the JSON.
      </figcaption>
    </figure>
  );
}
