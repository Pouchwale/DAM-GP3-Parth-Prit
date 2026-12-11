import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { useId } from 'react';
import { cn } from '@/lib/cn';

const fieldBase =
  'w-full min-w-0 rounded-md border-2 border-ink bg-white px-4 py-2.5 font-sans text-base font-semibold text-ink placeholder:text-fg2 placeholder:font-medium disabled:opacity-60 aria-[invalid=true]:border-pink-shade aria-[invalid=true]:shadow-pop-sm';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(fieldBase, className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(fieldBase, 'min-h-28 leading-[1.45]', className)} {...props} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(fieldBase, 'cursor-pointer appearance-auto pr-8', className)} {...props}>
      {children}
    </select>
  );
}

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('text-xs font-extrabold caps text-ink', className)} {...props} />;
}

interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  className?: string;
  /** Receives the generated id and aria props to spread on the control. */
  children: (props: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode;
}

/** Label + control + hint/error, wired for screen readers. */
export function Field({ label, hint, error, className, children }: FieldProps) {
  const id = useId();
  const msgId = `${id}-msg`;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': hint || error ? msgId : undefined })}
      {error ? (
        <p id={msgId} role="alert" className="m-0 text-sm font-bold text-pink-shade">
          {error}
        </p>
      ) : hint ? (
        <p id={msgId} className="m-0 text-sm font-semibold text-fg2">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
