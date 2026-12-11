import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

/** Stamp card: ink border, 12px radius, hard offset shadow in a brand colour. */
export const cardVariants = cva('rounded-md border-2 border-ink', {
  variants: {
    surface: { white: 'bg-white', yellow: 'bg-yellow', tint: 'bg-yellow-tint' },
    shadow: {
      none: '',
      ink: 'shadow-stamp-lg',
      inkSm: 'shadow-stamp',
      pink: 'shadow-pop',
      pinkSm: 'shadow-pop-sm',
      blue: 'shadow-cool',
      blueSm: 'shadow-cool-sm',
      yellow: 'shadow-sun',
    },
    pad: { none: '', sm: 'p-3.5', md: 'p-4', lg: 'p-5' },
  },
  defaultVariants: { surface: 'white', shadow: 'ink', pad: 'lg' },
});

export interface CardProps extends HTMLAttributes<HTMLDivElement>, VariantProps<typeof cardVariants> {}

export function Card({ className, surface, shadow, pad, ...props }: CardProps) {
  return <div className={cn(cardVariants({ surface, shadow, pad }), className)} {...props} />;
}

/** Small caps label used at the top of cards ("Documents stored", "What happens next"). */
export function Eyebrow({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('text-xs font-extrabold caps text-fg2', className)} {...props} />;
}
