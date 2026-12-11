import { DOC_STATUS_LABEL, type DocStatus, type Flag } from '@dam/shared';
import { Pill, type PillProps } from '@/components/ui/pill';

const STATUS_TONE: Record<DocStatus, PillProps['tone']> = {
  needs_review: 'yellow',
  complete: 'white',
  processing: 'orange',
  queued: 'muted',
  failed: 'pink',
};

/** Document status chip, as in the Home and Upload tables. */
export function StatusBadge({
  status,
  flagCounts,
  label,
  size,
}: {
  status: DocStatus;
  flagCounts?: { yellow: number; red: number };
  /** Overrides the text, e.g. "Reading 2 of 3" from the job step. */
  label?: string;
  size?: PillProps['size'];
}) {
  const open = flagCounts ? flagCounts.yellow + flagCounts.red : 0;
  const text =
    label ?? (status === 'needs_review' && open > 0 ? `Needs review · ${open} field${open === 1 ? '' : 's'}` : DOC_STATUS_LABEL[status]);
  return (
    <Pill tone={STATUS_TONE[status]} size={size}>
      {text}
    </Pill>
  );
}

const FLAG_TONE: Record<Flag, PillProps['tone']> = { red: 'pink', yellow: 'yellow', green: 'white' };
const FLAG_LABEL: Record<Flag, string> = { red: 'Red', yellow: 'Yellow', green: 'Green' };

export function FlagBadge({ flag, size = 'md' }: { flag: Flag; size?: PillProps['size'] }) {
  return (
    <Pill tone={FLAG_TONE[flag]} size={size}>
      {FLAG_LABEL[flag]}
    </Pill>
  );
}

/** "11 green · 2 yellow · 1 red" chips in the review band. */
export function FlagCounts({ green, yellow, red }: { green: number; yellow: number; red: number }) {
  return (
    <div className="flex flex-wrap gap-2.5">
      <Pill tone="white" size="lg">{green} green</Pill>
      <Pill tone="yellow" size="lg">{yellow} yellow</Pill>
      <Pill tone="pink" size="lg">{red} red</Pill>
    </div>
  );
}
