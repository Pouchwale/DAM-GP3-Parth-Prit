import { Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export const SEARCH_PLACEHOLDER = 'GST number, vendor, invoice or challan no., PO, vehicle, any word on the page';

/** The big search field from the Home mockup (ink frame, hard shadow, yellow button). */
export function SearchBox({
  initial = '',
  onSearch,
  size = 'lg',
  className,
}: {
  initial?: string;
  onSearch: (q: string) => void;
  size?: 'lg' | 'md';
  className?: string;
}) {
  const [q, setQ] = useState(initial);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSearch(q.trim());
  };
  return (
    <form role="search" onSubmit={submit} className={cn('flex max-w-[960px] flex-wrap items-stretch gap-4', className)}>
      <label htmlFor="q" className="sr-only">
        Search documents
      </label>
      <input
        id="q"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={SEARCH_PLACEHOLDER}
        className={cn(
          'min-w-0 flex-[1_1_320px] rounded-md border-3 border-ink bg-white font-semibold text-ink shadow-stamp placeholder:font-medium placeholder:text-fg2',
          size === 'lg' ? 'px-5 py-4 text-lg' : 'px-4 py-3 text-base',
        )}
      />
      <Button type="submit" variant="sun" size="lg" className="text-sm">
        <Search className="size-4" aria-hidden />
        Search
      </Button>
    </form>
  );
}
