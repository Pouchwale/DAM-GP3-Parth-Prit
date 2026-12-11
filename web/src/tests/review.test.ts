import { buildChanges, can, decide, initialDraft, progress, sortForReview, typeValue, undo, type FieldRead, type ReviewDraft } from '@dam/shared';
import { describe, expect, it } from 'vitest';

function read(field: string, flag: FieldRead['flag'], value: string | null, extra: Partial<FieldRead> = {}): FieldRead {
  return {
    field,
    pass2_value: value,
    pass3_value: value,
    final_value: value,
    flag,
    confidence: null,
    source: 'printed',
    reason: null,
    suggestion: null,
    crop_url: null,
    confirmed_by: null,
    confirmed_at: null,
    ...extra,
  };
}

const reads: FieldRead[] = [
  read('vendor_name', 'green', 'Shree Ambica Packaging'),
  read('grand_total', 'yellow', '47848.00'),
  read('invoice_date', 'yellow', '2026-12-04'),
  read('vendor_gstin', 'red', '24AAFFF8437M122', { suggestion: '24AAFFF8437M1Z2' }),
  read('po_no', 'yellow', 'PO-77', { confirmed_by: 'devyani', confirmed_at: '2026-12-05T10:00:00Z' }),
];

function ok(d: ReviewDraft | { error: string }): ReviewDraft {
  if (typeof (d as { error?: unknown }).error === 'string') throw new Error((d as { error: string }).error);
  return d as ReviewDraft;
}

describe('review flow', () => {
  it('puts red first, then yellow, then green', () => {
    const order = sortForReview(reads, 'purchase_invoice').map((r) => r.flag);
    expect(order.indexOf('red')).toBe(0);
    expect(order.lastIndexOf('green')).toBe(order.length - 1);
  });

  it('only open yellow and red fields need a person', () => {
    const draft = initialDraft(reads);
    expect(Object.keys(draft).sort()).toEqual(['grand_total', 'invoice_date', 'vendor_gstin']);
    expect(draft.invoice_date?.input).toBe('04/12/2026');
  });

  it('cannot complete until every flagged field is decided', () => {
    let draft = initialDraft(reads);
    expect(progress(reads, draft)).toMatchObject({ total: 3, done: 0, canComplete: false, pendingRed: ['vendor_gstin'] });

    draft = ok(decide(draft, reads[1]!));
    draft = ok(decide(draft, reads[2]!, '05/12/2026'));
    expect(progress(reads, draft)).toMatchObject({ done: 2, canComplete: false });

    draft = ok(decide(draft, reads[3]!, '24AAFFF8437M1Z2'));
    expect(progress(reads, draft).canComplete).toBe(true);

    expect(buildChanges(reads, draft)).toEqual([
      { field: 'grand_total', value: '47848.00', action: 'confirm' },
      { field: 'invoice_date', value: '2026-12-05', action: 'correct' },
      { field: 'vendor_gstin', value: '24AAFFF8437M1Z2', action: 'correct' },
    ]);
  });

  it('typing reopens a field and undo restores the read value', () => {
    let draft = ok(decide(initialDraft(reads), reads[1]!));
    draft = typeValue(draft, reads[1]!, '47,848');
    expect(draft.grand_total?.decision).toBe('pending');
    draft = undo(draft, reads[1]!);
    expect(draft.grand_total).toEqual({ input: '47848.00', decision: 'pending' });
  });

  it('a typed value that cannot be read is an error, not a decision', () => {
    const res = decide(initialDraft(reads), reads[2]!, '31/02/2026');
    expect(res).toEqual({ error: 'Enter a date as dd/mm/yyyy' });
  });
});

describe('roles', () => {
  it('matches the SPEC role table', () => {
    expect(can('superadmin', 'delete')).toBe(true);
    expect(can('accounts', 'review')).toBe(true);
    expect(can('accounts', 'delete')).toBe(false);
    expect(can('accounts', 'admin')).toBe(false);
    expect(can('viewer', 'upload')).toBe(false);
    expect(can('viewer', 'export')).toBe(true);
    expect(can(undefined, 'export')).toBe(false);
  });
});
