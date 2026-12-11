import { createApiClient } from '@dam/shared';
import { session } from './session';

/** Same origin: the API serves this dashboard from web/dist, and Vite proxies /api in dev. */
export const api = createApiClient({
  baseUrl: () => '',
  getToken: () => session.token(),
  onUnauthorized: () => {
    if (session.get()) session.set(null);
  },
});
