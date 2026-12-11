import { ChevronLeft, ChevronRight, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { AuthedImage } from './authed-image';

export interface DocumentViewerHandle {
  /** Zooms so a field box [x, y, w, h] (fractions of the page) fills most of the frame. */
  zoomToBox: (box: [number, number, number, number], page?: number | null) => void;
}

interface DocumentViewerProps {
  imagePath: string;
  pages: number;
  alt: string;
  className?: string;
}

/** Scanned page with scroll-wheel and pinch zoom, drag to pan, and a page switcher for PDFs. */
export const DocumentViewer = forwardRef<DocumentViewerHandle, DocumentViewerProps>(function DocumentViewer(
  { imagePath, pages, alt, className },
  ref,
) {
  const [page, setPage] = useState(1);
  const zoomRef = useRef<ReactZoomPanPinchRef>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const pendingBox = useRef<[number, number, number, number] | null>(null);

  function applyBox(box: [number, number, number, number]) {
    const z = zoomRef.current;
    const frame = frameRef.current;
    const img = imgRef.current;
    if (!z || !frame || !img) return;
    const [bx, by, bw, bh] = box;
    const fw = frame.clientWidth;
    const fh = frame.clientHeight;
    const cw = img.offsetWidth;
    const ch = img.offsetHeight;
    const scale = Math.min(6, Math.max(1, Math.min((fw * 0.8) / (bw * cw), (fh * 0.5) / (bh * ch))));
    const x = fw / 2 - (bx + bw / 2) * cw * scale;
    const y = fh / 2 - (by + bh / 2) * ch * scale;
    z.setTransform(x, y, scale, 250);
  }

  useImperativeHandle(ref, () => ({
    zoomToBox(box, targetPage) {
      if (targetPage && targetPage !== page && targetPage <= pages) {
        pendingBox.current = box;
        setPage(targetPage);
        return;
      }
      applyBox(box);
    },
  }));

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div
        ref={frameRef}
        className="relative aspect-[3/4] w-full overflow-hidden rounded-md border-2 border-ink bg-yellow-tint shadow-stamp-lg"
      >
        <TransformWrapper ref={zoomRef} minScale={1} maxScale={8} centerOnInit wheel={{ step: 0.15 }} doubleClick={{ mode: 'toggle', step: 1.5 }}>
          <TransformComponent wrapperStyle={{ width: '100%', height: '100%' }} contentStyle={{ width: '100%', height: '100%' }}>
            <AuthedImage
              key={page}
              path={imagePath}
              query={pages > 1 ? { page } : undefined}
              alt={pages > 1 ? `${alt}, page ${page} of ${pages}` : alt}
              className="h-full w-full"
              imgClassName="object-contain"
              onLoad={(img) => {
                imgRef.current = img;
                zoomRef.current?.resetTransform(0);
                if (pendingBox.current) {
                  const b = pendingBox.current;
                  pendingBox.current = null;
                  requestAnimationFrame(() => applyBox(b));
                }
              }}
            />
          </TransformComponent>
        </TransformWrapper>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button size="sm" aria-label="Zoom in" onClick={() => zoomRef.current?.zoomIn(0.5)}>
          <ZoomIn className="size-4" aria-hidden />
        </Button>
        <Button size="sm" aria-label="Zoom out" onClick={() => zoomRef.current?.zoomOut(0.5)}>
          <ZoomOut className="size-4" aria-hidden />
        </Button>
        <Button size="sm" onClick={() => zoomRef.current?.resetTransform()}>
          <Maximize2 className="size-4" aria-hidden />
          Fit page
        </Button>
        {pages > 1 ? (
          <div className="ml-auto flex items-center gap-2">
            <Button size="sm" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="size-4" aria-hidden />
            </Button>
            <span className="text-sm font-extrabold caps" aria-live="polite">
              Page {page} of {pages}
            </span>
            <Button size="sm" aria-label="Next page" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
              <ChevronRight className="size-4" aria-hidden />
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
});
