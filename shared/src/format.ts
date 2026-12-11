/** Display helpers. Money stays a string from end to end (never a float). */
import { fieldKind, type FieldKind } from './constants';

/** Groups digits the Indian way: 1,24,600. */
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3);
  return `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}`;
}

/**
 * "124600.00" -> "1,24,600"; "3649.50" -> "3,649.50". Paise are shown only when non-zero.
 * Returns "—" for null or text that is not a decimal.
 */
export function formatMoney(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!m) return value;
  const [, sign, whole = '0', frac = ''] = m;
  const paise = frac.padEnd(2, '0').slice(0, 2);
  const grouped = groupIndian(whole.replace(/^0+(?=\d)/, ''));
  return `${sign}${grouped}${paise === '00' ? '' : `.${paise}`}`;
}

/** "2026-12-04" -> "04/12/2026". Anything else is returned as it is. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : value;
}

/** ISO date-time -> "04/12/2026 16:42" in the device's zone (server and clients share one office). */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** "dd/mm/yyyy" or "dd-mm-yyyy" (also 2-digit years, as 20yy) -> "YYYY-MM-DD"; null when not a real date. */
export function parseDisplayDate(text: string): string | null {
  const m = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\s*$/.exec(text);
  if (!m) return /^\d{4}-\d{2}-\d{2}$/.test(text.trim()) ? text.trim() : null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let n = bytes;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i += 1;
  }
  return `${n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)} ${units[i]}`;
}

export function formatPercent(rate: number | null | undefined, digits = 1): string {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return '—';
  return `${(rate * 100).toFixed(digits)}%`;
}

export function formatCount(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return groupIndian(String(Math.trunc(n)));
}

/** "About 1 h 40 min left" style text from seconds. */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '—';
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** A field's API value as shown in an input: dates as dd/mm/yyyy, the rest unchanged. */
export function toInputValue(field: string, value: string | null | undefined): string {
  if (value === null || value === undefined) return '';
  return fieldKind(field) === 'date' ? formatDate(value) : value;
}

/** A field's value as shown read-only: dates dd/mm/yyyy, money grouped. */
export function displayFieldValue(field: string, value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const kind = fieldKind(field);
  if (kind === 'date') return formatDate(value);
  if (kind === 'money') return formatMoney(value);
  return value;
}

/**
 * What a person typed -> the value sent to the API. GSTIN and vehicle numbers are upper-cased with
 * spaces and hyphens dropped; money loses its commas; dates become YYYY-MM-DD.
 * Returns { error } when the input cannot be turned into the field's form.
 */
export function toApiValue(field: string, input: string): { value: string | null } | { error: string } {
  const text = input.trim();
  if (text === '') return { value: null };
  const kind: FieldKind = fieldKind(field);
  switch (kind) {
    case 'gstin':
      return { value: text.toUpperCase().replace(/[\s-]/g, '') };
    case 'vehicle':
      return { value: text.toUpperCase().replace(/[\s-]/g, '') };
    case 'money': {
      const plain = text.replace(/[,\s]/g, '').replace(/^(Rs\.?|₹)/i, '');
      return /^-?\d+(\.\d{1,2})?$/.test(plain) ? { value: plain } : { error: 'Enter an amount like 47848 or 3649.50' };
    }
    case 'date': {
      const iso = parseDisplayDate(text);
      return iso ? { value: iso } : { error: 'Enter a date as dd/mm/yyyy' };
    }
    default:
      return { value: text };
  }
}

const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Format and mod-36 check digit of a GSTIN, for instant feedback while typing.
 * The API's python-stdnum check stays the authority.
 */
export function checkGstin(value: string): { ok: true } | { ok: false; reason: string } {
  const v = value.toUpperCase().replace(/[\s-]/g, '');
  if (v.length !== 15) return { ok: false, reason: `GSTIN has 15 characters, this has ${v.length}` };
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v)) {
    return { ok: false, reason: 'Pattern should be 99AAAAA9999A9Z9' };
  }
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const product = GSTIN_CHARS.indexOf(v[i]!) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  const check = GSTIN_CHARS[(36 - (sum % 36)) % 36];
  return check === v[14] ? { ok: true } : { ok: false, reason: `Check digit should be ${check}` };
}

/** Indian vehicle number: AA99AA9999, AA99A9999 or the BH series (22BH1234AA). */
export function checkVehicleNo(value: string): boolean {
  const v = value.toUpperCase().replace(/[\s-]/g, '');
  return /^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{4}$/.test(v) || /^\d{2}BH\d{4}[A-Z]{1,2}$/.test(v);
}
