/**
 * Review-form logic shared by the web Review screen and the app Review screen.
 * SPEC "Flag levels": yellow and red fields need a person; red must be corrected or explicitly
 * overridden before the document can be completed. Nothing enters the record unseen.
 */
import { FIELD_ORDER, type DocType } from './constants';
import { toApiValue, toInputValue } from './format';
import type { FieldChange, FieldRead } from './schemas';

export type Decision = 'pending' | 'confirmed' | 'corrected';

export interface DraftField {
  /** Text in the input, in display form (dates as dd/mm/yyyy). */
  input: string;
  decision: Decision;
}

export type ReviewDraft = Record<string, DraftField>;

const FLAG_RANK = { red: 0, yellow: 1, green: 2 } as const;

function orderIndex(docType: DocType, field: string): number {
  const i = (FIELD_ORDER[docType] as string[]).indexOf(field);
  return i === -1 ? 999 : i;
}

/** Red first, then yellow, then green; inside a flag, the document type's field order. */
export function sortForReview(reads: FieldRead[], docType: DocType): FieldRead[] {
  return [...reads].sort(
    (a, b) => FLAG_RANK[a.flag] - FLAG_RANK[b.flag] || orderIndex(docType, a.field) - orderIndex(docType, b.field),
  );
}

export function needsPerson(read: FieldRead): boolean {
  return read.flag !== 'green' && !read.confirmed_at;
}

export function initialDraft(reads: FieldRead[]): ReviewDraft {
  const draft: ReviewDraft = {};
  for (const r of reads) {
    if (!needsPerson(r)) continue;
    draft[r.field] = { input: toInputValue(r.field, r.final_value ?? r.pass2_value), decision: 'pending' };
  }
  return draft;
}

function same(a: string | null, b: string | null): boolean {
  return (a ?? '').trim() === (b ?? '').trim();
}

/** Typing reopens the field: the person confirms the new text with the field's Confirm button. */
export function typeValue(draft: ReviewDraft, read: FieldRead, input: string): ReviewDraft {
  return { ...draft, [read.field]: { input, decision: 'pending' } };
}

/**
 * The person accepts the input as it stands. Same as read -> confirmed (for a red field this is the
 * explicit override); different -> corrected.
 */
export function decide(draft: ReviewDraft, read: FieldRead, input?: string): ReviewDraft | { error: string } {
  const text = input ?? draft[read.field]?.input ?? '';
  const parsed = toApiValue(read.field, text);
  if ('error' in parsed) return parsed;
  const decision: Decision = same(parsed.value, read.final_value ?? read.pass2_value) ? 'confirmed' : 'corrected';
  return { ...draft, [read.field]: { input: text, decision } };
}

/** decide() returns a draft or { error }; a draft is a string-keyed record, so `'error' in x` cannot narrow it. */
export function isDecideError(x: ReviewDraft | { error: string }): x is { error: string } {
  return typeof (x as { error?: unknown }).error === 'string';
}

export function undo(draft: ReviewDraft, read: FieldRead): ReviewDraft {
  return { ...draft, [read.field]: { input: toInputValue(read.field, read.final_value ?? read.pass2_value), decision: 'pending' } };
}

export interface ReviewProgress {
  total: number;
  done: number;
  pendingRed: string[];
  pendingYellow: string[];
  canComplete: boolean;
}

export function progress(reads: FieldRead[], draft: ReviewDraft): ReviewProgress {
  const open = reads.filter(needsPerson);
  const pending = open.filter((r) => (draft[r.field]?.decision ?? 'pending') === 'pending');
  const pendingRed = pending.filter((r) => r.flag === 'red').map((r) => r.field);
  const pendingYellow = pending.filter((r) => r.flag === 'yellow').map((r) => r.field);
  return {
    total: open.length,
    done: open.length - pending.length,
    pendingRed,
    pendingYellow,
    canComplete: pending.length === 0,
  };
}

/** The PATCH body's `changes` for every decided field. Throws when a typed value is not valid. */
export function buildChanges(reads: FieldRead[], draft: ReviewDraft): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const r of reads) {
    const d = draft[r.field];
    if (!d || d.decision === 'pending') continue;
    const parsed = toApiValue(r.field, d.input);
    if ('error' in parsed) throw new Error(`${r.field}: ${parsed.error}`);
    const original = r.final_value ?? r.pass2_value;
    changes.push({
      field: r.field,
      value: parsed.value,
      action: same(parsed.value, original) ? 'confirm' : 'correct',
    });
  }
  return changes;
}
