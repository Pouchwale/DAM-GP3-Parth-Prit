import { cn } from '@/lib/cn';

/** Chunky progress bar from the storage mockup. */
export function ProgressBar({ value, max, label, className }: { value: number; max: number; label: string; className?: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn('h-5 overflow-hidden rounded-pill border-2 border-ink bg-white', className)}
    >
      <div className="h-full bg-pink transition-[width] duration-300" style={{ width: `${pct}%` }} />
    </div>
  );
}
