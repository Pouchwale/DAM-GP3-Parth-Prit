/** TanStack Query keys used by web and app, so invalidation is the same on both. */
import type { SearchParams } from './schemas';

export const qk = {
  me: ['me'] as const,
  meta: ['meta'] as const,
  stats: ['stats'] as const,
  health: ['health'] as const,
  review: ['review'] as const,
  search: (p: SearchParams) => ['search', p] as const,
  searchAll: ['search'] as const,
  document: (id: number) => ['document', id] as const,
  job: (id: number) => ['job', id] as const,
  parties: (q?: string, kind?: string) => ['parties', q ?? '', kind ?? ''] as const,
  partiesAll: ['parties'] as const,
  admin: {
    users: ['admin', 'users'] as const,
    sessions: (userId: number) => ['admin', 'users', userId, 'sessions'] as const,
    storage: ['admin', 'storage'] as const,
    models: ['admin', 'models'] as const,
    queue: (status?: string) => ['admin', 'queue', status ?? 'all'] as const,
    queueAll: ['admin', 'queue'] as const,
    templates: ['admin', 'templates'] as const,
    accuracy: (q: object) => ['admin', 'accuracy', q] as const,
    audit: (q: object) => ['admin', 'audit', q] as const,
    backups: ['admin', 'backups'] as const,
    downloads: ['admin', 'downloads'] as const,
  },
};

/** Statuses that still change on their own, so screens keep polling while one is shown. */
export const LIVE_STATUSES = new Set(['queued', 'processing', 'running']);
