import { fieldKind, fieldLabel, toInputValue, type DocType, type DraftField, type FieldRead } from '@dam/shared';
import { Check, Crosshair, Undo2, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pill } from '@/components/ui/pill';
import { cn } from '@/lib/cn';
import { api } from '@/lib/api';
import { AuthedImage } from './authed-image';
import { FlagBadge } from './badges';

interface Props {
  read: FieldRead;
  docId: number;
  docType: DocType;
  draft: DraftField;
  error?: string;
  onType: (input: string) => void;
  onDecide: (input?: string) => void;
  onUndo: () => void;
  onZoom?: () => void;
}

const INPUT_MODE: Record<string, React.HTMLAttributes<HTMLInputElement>['inputMode']> = {
  money: 'decimal',
  date: 'numeric',
  number: 'decimal',
};

/**
 * One yellow or red field on the Review screen: why it was flagged, the crop of the page where it
 * was read, the value to confirm or fix, and the rules' suggestion if there is one.
 */
export function FieldReviewCard({ read, docId, docType, draft, error, onType, onDecide, onUndo, onZoom }: Props) {
  const label = fieldLabel(read.field, docType);
  const inputId = `f-${read.field}`;
  const decided = draft.decision !== 'pending';
  const original = toInputValue(read.field, read.final_value ?? read.pass2_value);
  const changed = draft.input.trim() !== original.trim();
  const suggestion = read.suggestion ? toInputValue(read.field, read.suggestion) : null;
  const red = read.flag === 'red';

  return (
    <section
      aria-labelledby={`${inputId}-label`}
      className={cn(
        'flex flex-col gap-3 rounded-md border-2 border-ink p-4',
        decided ? 'bg-white shadow-stamp' : red ? 'bg-white shadow-pop' : 'bg-yellow-tint shadow-stamp',
      )}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <FlagBadge flag={read.flag} size="sm" />
        <label id={`${inputId}-label`} htmlFor={inputId} className="text-sm font-extrabold caps">
          {label}
        </label>
        {read.source === 'handwritten' ? <Pill tone="white" size="sm">Handwritten</Pill> : null}
        {decided ? (
          <Pill tone="ink" size="sm" className="ml-auto">
            <Check className="size-3" aria-hidden />
            {draft.decision === 'corrected' ? 'Corrected' : 'Confirmed'}
          </Pill>
        ) : null}
      </div>
      {read.reason ? <p className="m-0 text-sm font-bold">{read.reason}</p> : null}
      <button
        type="button"
        onClick={onZoom}
        disabled={!onZoom}
        className="block cursor-zoom-in overflow-hidden rounded-sm border-2 border-ink bg-white p-0 disabled:cursor-default"
        aria-label={onZoom ? `Show ${label} on the page` : undefined}
      >
        <AuthedImage
          path={read.crop_url ?? api.documents.cropPath(docId, read.field)}
          alt={`${label} as written on the document`}
          className="max-h-24 min-h-14 w-full"
          imgClassName="object-contain"
        />
      </button>
      {read.pass3_value && read.pass3_value !== read.pass2_value ? (
        <p className="m-0 text-xs font-semibold text-fg2">
          The two reads disagree: “{toInputValue(read.field, read.pass2_value)}” and “{toInputValue(read.field, read.pass3_value)}”.
        </p>
      ) : null}
      <div className="flex flex-wrap items-stretch gap-2.5">
        <Input
          id={inputId}
          value={draft.input}
          inputMode={INPUT_MODE[fieldKind(read.field)]}
          placeholder={fieldKind(read.field) === 'date' ? 'dd/mm/yyyy' : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-err` : undefined}
          onChange={(e) => onType(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
              e.preventDefault();
              onDecide();
            }
          }}
          className={cn('flex-[1_1_200px] font-bold', fieldKind(read.field) === 'gstin' && 'font-mono uppercase')}
        />
        {decided ? (
          <Button onClick={onUndo}>
            <Undo2 className="size-4" aria-hidden />
            Undo
          </Button>
        ) : (
          <Button variant="sun" onClick={() => onDecide()}>
            <Check className="size-4" aria-hidden />
            {changed ? 'Save fix' : red ? 'Keep as read' : 'Confirm'}
          </Button>
        )}
      </div>
      {error ? (
        <p id={`${inputId}-err`} role="alert" className="m-0 text-sm font-bold text-pink-shade">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2.5">
        {suggestion && suggestion !== draft.input ? (
          <Button size="sm" onClick={() => onDecide(suggestion)}>
            <Wand2 className="size-4" aria-hidden />
            Use {suggestion}
          </Button>
        ) : null}
        {onZoom ? (
          <Button size="sm" variant="ghost" onClick={onZoom}>
            <Crosshair className="size-4" aria-hidden />
            Zoom to field
          </Button>
        ) : null}
      </div>
    </section>
  );
}
