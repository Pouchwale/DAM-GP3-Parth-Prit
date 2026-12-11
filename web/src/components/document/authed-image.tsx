import { ImageOff, Loader2 } from 'lucide-react';
import { useAuthedImage } from '@/lib/hooks';
import { cn } from '@/lib/cn';

interface AuthedImageProps {
  path: string | null | undefined;
  query?: Record<string, string | number>;
  alt: string;
  className?: string;
  imgClassName?: string;
  onLoad?: (img: HTMLImageElement) => void;
}

/** An API image (page, thumbnail, crop) fetched with the session token. */
export function AuthedImage({ path, query, alt, className, imgClassName, onLoad }: AuthedImageProps) {
  const state = useAuthedImage(path, query);
  if (state.status === 'ready') {
    return (
      <img
        src={state.url}
        alt={alt}
        className={cn('block', imgClassName, className)}
        onLoad={(e) => onLoad?.(e.currentTarget)}
        draggable={false}
      />
    );
  }
  return (
    <div
      className={cn('flex items-center justify-center gap-2 bg-yellow-tint text-xs font-bold text-ink', className)}
      role={state.status === 'error' ? 'img' : undefined}
      aria-label={state.status === 'error' ? `${alt} (could not load)` : undefined}
    >
      {!path ? (
        <ImageOff className="size-5" aria-hidden />
      ) : state.status === 'error' ? (
        <>
          <ImageOff className="size-5" aria-hidden />
          <span>Image not available</span>
        </>
      ) : (
        <Loader2 className="size-5 animate-spin" aria-hidden />
      )}
    </div>
  );
}
