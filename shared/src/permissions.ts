/**
 * What each role may do (SPEC "Users and roles"). The API enforces these; clients use them only
 * to hide controls a person cannot use.
 */
import type { Role } from './constants';

export type Action = 'upload' | 'review' | 'edit' | 'link' | 'reprocess' | 'delete' | 'export' | 'download' | 'admin';

const ALLOWED: Record<Role, ReadonlySet<Action>> = {
  superadmin: new Set<Action>(['upload', 'review', 'edit', 'link', 'reprocess', 'delete', 'export', 'download', 'admin']),
  accounts: new Set<Action>(['upload', 'review', 'edit', 'link', 'reprocess', 'export', 'download']),
  viewer: new Set<Action>(['export', 'download']),
};

export function can(role: Role | null | undefined, action: Action): boolean {
  return !!role && ALLOWED[role].has(action);
}
