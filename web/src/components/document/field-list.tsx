import { displayFieldValue, fieldLabel, FIELD_ORDER, type DocType } from '@dam/shared';
import { cn } from '@/lib/cn';

/** Final field values as label/value pairs (green grid on Review, field list on Document). */
export function FieldList({
  fields,
  docType,
  columns = 2,
  only,
}: {
  fields: Record<string, string | null>;
  docType: DocType;
  columns?: 1 | 2;
  /** Show only these field names. */
  only?: string[];
}) {
  const order = FIELD_ORDER[docType] as string[];
  const names = (only ?? Object.keys(fields))
    .filter((n) => fields[n] !== null && fields[n] !== undefined && fields[n] !== '')
    .sort((a, b) => (order.indexOf(a) === -1 ? 999 : order.indexOf(a)) - (order.indexOf(b) === -1 ? 999 : order.indexOf(b)));
  if (names.length === 0) return <p className="m-0 text-base font-semibold text-fg2">No fields yet.</p>;
  return (
    <dl className={cn('m-0 grid gap-x-4 gap-y-2.5 text-sm', columns === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1')}>
      {names.map((n) => (
        <div key={n} className="flex min-w-0 flex-col gap-0.5 border-b-2 border-ink pb-2">
          <dt className="text-xs font-extrabold caps text-fg2">{fieldLabel(n, docType)}</dt>
          <dd className="m-0 font-bold break-words">{displayFieldValue(n, fields[n])}</dd>
        </div>
      ))}
    </dl>
  );
}
