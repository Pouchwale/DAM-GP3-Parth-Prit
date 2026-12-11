/** Small pieces shared by the superadmin pages (kept here so the shared kit stays untouched). */
import { parseDisplayDate } from '@dam/shared';
import type { ReactNode } from 'react';
import { Card, Eyebrow } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { Skeleton, errorMessage } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';

/** Toast helpers for mutations: success in yellow, failures with the API's own message. */
export function useNotify() {
  const toast = useToast();
  return {
    ok: (text: string) => toast(text, 'ok'),
    fail: (err: unknown) => toast(errorMessage(err), 'error'),
  };
}

/** Placeholder rows while a table loads. */
export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2" role="status" aria-label="Loading">
      <Skeleton className="h-11" />
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-12" />
      ))}
    </div>
  );
}

/** Checkbox with a caps label, 44px tall so it is easy to hit. */
export function ToggleField({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-xs font-extrabold caps">
        <input
          type="checkbox"
          className="m-0 size-5 cursor-pointer accent-ink"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        {label}
      </label>
      {hint ? <p className="m-0 text-sm font-semibold text-fg2">{hint}</p> : null}
    </div>
  );
}

/** Date filter typed as dd/mm/yyyy. Returns the ISO date through `iso` (undefined when empty or invalid). */
export function dateFilterValue(text: string): { iso: string | undefined; error?: string } {
  if (text.trim() === '') return { iso: undefined };
  const iso = parseDisplayDate(text);
  return iso ? { iso } : { iso: undefined, error: 'Enter a date as dd/mm/yyyy' };
}

export function DateFilter({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  const { error } = dateFilterValue(value);
  return (
    <Field label={label} error={error}>
      {(p) => (
        <Input {...p} inputMode="numeric" placeholder="dd/mm/yyyy" value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </Field>
  );
}

/** A labelled number in a stamp card (VRAM, last backup, APK version). */
export function StatCard({
  eyebrow,
  value,
  children,
  className,
  surface = 'white',
  shadow = 'ink',
}: {
  eyebrow: ReactNode;
  value: ReactNode;
  children?: ReactNode;
  className?: string;
  surface?: 'white' | 'yellow';
  shadow?: 'ink' | 'blue' | 'pink';
}) {
  return (
    <Card surface={surface} shadow={shadow} className={cn('flex flex-col gap-3', className)}>
      <Eyebrow className="text-ink">{eyebrow}</Eyebrow>
      <span className="font-display text-[32px] leading-[0.92] font-black sm:text-[40px]">{value}</span>
      {children}
    </Card>
  );
}

/** Inline bar for a 0..1 rate, with the percentage as text next to it (no chart library). */
export function RateBar({ rate, label, tone = 'ink' }: { rate: number; label: string; tone?: 'ink' | 'pink' | 'blue' }) {
  const pct = Number.isFinite(rate) ? Math.min(100, Math.max(0, rate * 100)) : 0;
  return (
    <div className="flex items-center gap-3">
      <div
        role="img"
        aria-label={`${label} ${pct.toFixed(1)}%`}
        className="h-3 w-24 shrink-0 overflow-hidden rounded-pill border-2 border-ink bg-white sm:w-32"
      >
        <div
          className={cn('h-full', tone === 'pink' ? 'bg-pink' : tone === 'blue' ? 'bg-blue' : 'bg-ink')}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="tabular-nums">{pct.toFixed(1)}%</span>
    </div>
  );
}

/** The drive letter of a Windows root ("D:\\Scans" -> "D:"), or the whole path when it has none. */
export function driveOf(rootPath: string): string {
  const m = /^([A-Za-z]:)/.exec(rootPath);
  return m ? m[1]!.toUpperCase() : rootPath;
}
