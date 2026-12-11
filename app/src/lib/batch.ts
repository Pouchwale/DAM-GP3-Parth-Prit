/**
 * The scan setup choice (document type, company, department). It applies to every photo or file
 * added next, so it is kept on the phone until changed.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DOC_TYPES, type DocType } from '@dam/shared';
import { createStore, useStore } from './store';

const KEY = 'dam.batch';

export interface Batch {
  docType: DocType;
  companyId: number | null;
  /** Kept for the summary strip so it shows while the server is unreachable. */
  companyName: string | null;
  department: string | null;
  /** True once the person has gone through Scan setup at least once. */
  chosen: boolean;
}

const initial: Batch = { docType: 'purchase_invoice', companyId: null, companyName: null, department: null, chosen: false };

export const batchStore = createStore<Batch>(initial);

export function useBatch(): Batch {
  return useStore(batchStore);
}

export async function loadBatch(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as Partial<Batch>;
    batchStore.set({
      docType: DOC_TYPES.includes(saved.docType as DocType) ? (saved.docType as DocType) : initial.docType,
      companyId: typeof saved.companyId === 'number' ? saved.companyId : null,
      companyName: typeof saved.companyName === 'string' ? saved.companyName : null,
      department: typeof saved.department === 'string' ? saved.department : null,
      chosen: saved.chosen === true,
    });
  } catch {
    // A broken saved value just means the person picks again.
  }
}

export async function saveBatch(next: Omit<Batch, 'chosen'>): Promise<void> {
  const value: Batch = { ...next, chosen: true };
  batchStore.set(value);
  await AsyncStorage.setItem(KEY, JSON.stringify(value));
}

/** "GP3 · Accounts" style line for the summary strip. */
export function batchSummary(b: Batch): string {
  return [b.companyName ?? 'No company', b.department ?? 'No department'].join(' · ');
}
