import { CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

type Tone = 'ok' | 'error';
interface ToastItem {
  id: number;
  tone: Tone;
  text: string;
}

const ToastContext = createContext<((text: string, tone?: Tone) => void) | null>(null);

/** Short confirmation messages, bottom right, pink "pop" shadow (brand toast). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const remove = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (text: string, tone: Tone = 'ok') => {
      const id = Date.now() + Math.random();
      setItems((xs) => [...xs.slice(-3), { id, tone, text }]);
      setTimeout(() => remove(id), tone === 'error' ? 8000 : 4000);
    },
    [remove],
  );
  const value = useMemo(() => push, [push]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="fixed right-4 bottom-4 z-50 flex w-[min(420px,calc(100vw-2rem))] flex-col gap-3">
        {items.map((t) => {
          const Icon = t.tone === 'ok' ? CheckCircle2 : AlertTriangle;
          return (
            <div
              key={t.id}
              role={t.tone === 'error' ? 'alert' : 'status'}
              className={cn(
                'flex items-start gap-3 rounded-md border-2 border-ink p-4 text-base font-bold',
                t.tone === 'ok' ? 'bg-yellow shadow-pop' : 'bg-white shadow-pop',
              )}
            >
              <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
              <span className="flex-1">{t.text}</span>
              <button type="button" aria-label="Dismiss" onClick={() => remove(t.id)} className="cursor-pointer rounded-pill p-0.5 hover:bg-white">
                <X className="size-4" aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
