import { X } from 'lucide-react';
import { Dialog as D } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './button';

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
}

/** Modal panel: yellow title band, ink frame, hard shadow. */
export function Dialog({ open, onOpenChange, title, description, children, footer, className }: DialogProps) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-ink/50" />
        <D.Content
          className={cn(
            'fixed top-1/2 left-1/2 z-50 flex max-h-[90vh] w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-lg border-3 border-ink bg-white shadow-stamp-xl',
            className,
          )}
        >
          <div className="flex items-start gap-3 border-b-3 border-ink bg-yellow px-5 py-4">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <D.Title className="text-3xl">{title}</D.Title>
              {description ? (
                <D.Description className="m-0 text-sm font-semibold">{description}</D.Description>
              ) : (
                <D.Description className="sr-only">{title}</D.Description>
              )}
            </div>
            <D.Close asChild>
              <Button size="icon" aria-label="Close" className="size-10">
                <X className="size-5" aria-hidden />
              </Button>
            </D.Close>
          </div>
          <div className="flex flex-col gap-4 overflow-y-auto p-5">{children}</div>
          {footer ? <div className="flex flex-wrap justify-end gap-3 border-t-2 border-ink px-5 py-4">{footer}</div> : null}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

interface ConfirmProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  loading?: boolean;
  danger?: boolean;
}

export function ConfirmDialog({ open, onOpenChange, title, body, confirmLabel, onConfirm, loading, danger }: ConfirmProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-base font-semibold leading-[1.45]">{body}</div>
    </Dialog>
  );
}
