import { useEffect, useState } from 'react';
import { api } from './api';

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export type AuthedImageState =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; url: string }
  | { status: 'error'; message: string };

/**
 * Images and crops need the bearer token, which an <img src> cannot send, so they are fetched
 * as Blobs and shown through object URLs. The browser still caches the response.
 */
export function useAuthedImage(path: string | null | undefined, query?: Record<string, string | number>): AuthedImageState {
  const [state, setState] = useState<AuthedImageState>({ status: 'idle' });
  const key = path ? `${path}?${JSON.stringify(query ?? {})}` : null;

  useEffect(() => {
    if (!path) {
      setState({ status: 'idle' });
      return;
    }
    const ctrl = new AbortController();
    let url: string | null = null;
    setState({ status: 'loading' });
    api
      .getBlob(path, query, ctrl.signal)
      .then((blob) => {
        url = URL.createObjectURL(blob);
        setState({ status: 'ready', url });
      })
      .catch((err: unknown) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setState({ status: 'error', message: err instanceof Error ? err.message : 'Image failed to load' });
      });
    return () => {
      ctrl.abort();
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key covers path and query
  }, [key]);

  return state;
}
