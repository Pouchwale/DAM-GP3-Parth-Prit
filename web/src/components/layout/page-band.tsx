import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

const TONES = {
  pink: 'bg-pink',
  blue: 'bg-blue',
  orange: 'bg-orange',
  yellow: 'bg-yellow',
} as const;

interface PageBandProps {
  tone: keyof typeof TONES;
  /** Small caps line above the title. Yellow on saturated bands, ink on yellow. */
  eyebrow?: ReactNode;
  title: ReactNode;
  /** Bold 19px line under the title (white on saturated bands meets large-text contrast). */
  lead?: ReactNode;
  aside?: ReactNode;
  children?: ReactNode;
  size?: 'hero' | 'page' | 'compact';
  className?: string;
}

/** The coloured top band every screen opens with (Home pink, Upload blue, Review orange). */
export function PageBand({ tone, eyebrow, title, lead, aside, children, size = 'page', className }: PageBandProps) {
  const onColour = tone !== 'yellow';
  return (
    <section
      className={cn(
        TONES[tone],
        'border-b-3 border-ink px-4 sm:px-8 lg:px-12',
        size === 'hero' ? 'py-10 sm:py-14' : size === 'page' ? 'py-8 sm:py-10' : 'py-6',
        className,
      )}
    >
      <div className="flex flex-wrap items-end gap-6">
        <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-3">
          {eyebrow ? (
            <p className={cn('m-0 text-sm font-extrabold caps', onColour ? 'text-yellow' : 'text-ink')}>{eyebrow}</p>
          ) : null}
          <h1
            className={cn(
              onColour ? 'text-white' : 'text-ink',
              size === 'hero' ? 'text-5xl sm:text-[64px]' : size === 'page' ? 'text-4xl sm:text-[56px]' : 'text-3xl sm:text-[40px]',
            )}
          >
            {title}
          </h1>
          {lead ? (
            <p className={cn('m-0 max-w-2xl text-[19px] font-bold', onColour ? 'text-white' : 'text-ink')}>{lead}</p>
          ) : null}
        </div>
        {aside}
      </div>
      {children ? <div className="mt-6 flex flex-col gap-6">{children}</div> : null}
    </section>
  );
}

/** Content area under the band, with the mockups' 48px desktop gutter. */
export function PageBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('flex flex-col gap-8 px-4 py-8 sm:px-8 lg:px-12 lg:py-10', className)}>{children}</div>;
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-4', className)}>
      <h2 className="text-[28px] sm:text-[32px]">{children}</h2>
      {action ? <div className="ml-auto flex flex-wrap gap-3">{action}</div> : null}
    </div>
  );
}
