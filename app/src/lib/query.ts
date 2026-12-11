import { ApiError, can, qk, type Action } from '@dam/shared';
import { QueryClient, focusManager, useQuery } from '@tanstack/react-query';
import { AppState, type AppStateStatus } from 'react-native';
import { api, useSession } from './session';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // The office LAN has no internet, so the "online" check would lie; always try the server.
      networkMode: 'always',
      staleTime: 15_000,
      retry: (count, err) => {
        if (err instanceof ApiError && err.status >= 400 && err.status < 500) return false;
        return count < 1;
      },
    },
    mutations: { networkMode: 'always', retry: false },
  },
});

/** Refetch active queries when the app comes back to the foreground. */
export function bindFocusManager(): () => void {
  const sub = AppState.addEventListener('change', (status: AppStateStatus) => {
    focusManager.setFocused(status === 'active');
  });
  return () => sub.remove();
}

/** Companies and departments for scan setup; rarely changes, so kept for an hour. */
export function useMeta() {
  return useQuery({ queryKey: qk.meta, queryFn: () => api.meta(), staleTime: 60 * 60_000 });
}

export function useCan(action: Action): boolean {
  const { user } = useSession();
  return can(user?.role, action);
}

/** Human message for any thrown value. */
export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return 'Something went wrong.';
}

export function isNetworkError(err: unknown): boolean {
  return err instanceof ApiError && err.isNetwork;
}
