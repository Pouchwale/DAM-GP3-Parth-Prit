import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { Slot } from 'radix-ui';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

/** Pill buttons with ink border and a hard shadow that presses in (PouchWale). */
export const buttonVariants = cva(
  'press inline-flex items-center justify-center gap-2 rounded-pill border-2 border-ink font-sans font-extrabold caps whitespace-nowrap cursor-pointer select-none no-underline disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        /** Main action: pink. White text is fine here because it is 14px extra-bold caps on a pill. */
        primary: 'bg-pink text-white shadow-stamp hover:bg-pink-shade hover:text-white',
        /** Yellow: confirm a field, search. */
        sun: 'bg-yellow text-ink shadow-stamp hover:bg-yellow-shade hover:text-ink',
        secondary: 'bg-white text-ink hover:bg-yellow-tint hover:text-ink',
        ghost: 'border-transparent bg-transparent text-ink hover:bg-yellow-tint hover:text-ink',
        danger: 'bg-orange text-white shadow-stamp hover:bg-orange-shade hover:text-white',
      },
      size: {
        sm: 'min-h-9 px-3.5 text-xs',
        md: 'min-h-11 px-5 text-xs',
        lg: 'min-h-12 px-7 text-sm',
        icon: 'size-11 p-0',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  /** Render the child (e.g. a router Link) with button styling. */
  asChild?: boolean;
  loading?: boolean;
}

export function Button({ className, variant, size, asChild, loading, disabled, children, type, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button';
  return (
    <Comp
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={asChild ? undefined : disabled || loading}
      type={asChild ? undefined : (type ?? 'button')}
      aria-busy={loading || undefined}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {children}
        </>
      )}
    </Comp>
  );
}
