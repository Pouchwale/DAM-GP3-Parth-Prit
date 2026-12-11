import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

/** Small status chip. White text only on the saturated tones, and only bold caps. */
export const pillVariants = cva(
  'inline-flex items-center gap-1.5 rounded-pill border-2 border-ink font-extrabold caps whitespace-nowrap',
  {
    variants: {
      tone: {
        white: 'bg-white text-ink',
        muted: 'bg-white text-fg2',
        yellow: 'bg-yellow text-ink',
        pink: 'bg-pink text-white',
        blue: 'bg-blue text-white',
        orange: 'bg-orange text-white',
        ink: 'bg-ink text-white',
      },
      size: {
        sm: 'px-2.5 py-0.5 text-[11px]',
        md: 'px-3 py-1 text-xs',
        lg: 'px-3.5 py-2 text-xs',
      },
    },
    defaultVariants: { tone: 'white', size: 'md' },
  },
);

export interface PillProps extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof pillVariants> {}

export function Pill({ className, tone, size, ...props }: PillProps) {
  return <span className={cn(pillVariants({ tone, size }), className)} {...props} />;
}
