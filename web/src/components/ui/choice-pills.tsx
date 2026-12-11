import { useId } from 'react';
import { cn } from '@/lib/cn';

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
}

interface ChoicePillsProps<T extends string> {
  legend: string;
  options: readonly ChoiceOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  className?: string;
  /** Shown visually; the legend is always there for screen readers. */
  showLegend?: boolean;
}

/** Single choice as big pills (document type, company, department). Native radios underneath. */
export function ChoicePills<T extends string>({ legend, options, value, onChange, className, showLegend = true }: ChoicePillsProps<T>) {
  const name = useId();
  return (
    <fieldset className={cn('m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0', className)}>
      <legend className={cn('mb-2.5 text-xs font-extrabold caps', !showLegend && 'sr-only')}>{legend}</legend>
      <div className="flex flex-wrap gap-3">
        {options.map((o) => {
          const checked = o.value === value;
          return (
            <label
              key={o.value}
              className={cn(
                'press flex min-h-11 cursor-pointer items-center gap-2.5 rounded-pill border-2 border-ink px-5 text-sm font-extrabold caps has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-pink',
                checked ? 'bg-pink text-white shadow-stamp' : 'bg-white text-ink hover:bg-yellow-tint',
              )}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={checked}
                onChange={() => onChange(o.value)}
                className="m-0 size-4 accent-ink"
              />
              {o.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
