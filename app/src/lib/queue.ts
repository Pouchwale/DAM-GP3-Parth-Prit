/**
 * Offline upload queue. Files are copied into the app's document directory with a small JSON
 * index, wait there while the server is unreachable, and upload one document per request when it
 * is back. Capped at 200 files or 1 GB (SPEC "Mobile APK"), with a warning from 80%.
 */
import { ApiError, type DocType, type DocStatus } from '@dam/shared';
import { Directory, File, Paths } from 'expo-file-system';
import { api, sessionStore } from './session';
import { createStore, useStore } from './store';

export const QUEUE_MAX_FILES = 200;
export const QUEUE_MAX_BYTES = 1024 * 1024 * 1024;
export const QUEUE_WARN_RATIO = 0.8;
/** Finished items stay in the list this long so people can see how they went. */
const KEEP_FINISHED_MS = 3 * 24 * 60 * 60 * 1000;

export type QueueStatus = 'waiting' | 'uploading' | 'uploaded' | 'failed';

export interface QueueFile {
  /** Name sent to the server. */
  name: string;
  mime: string;
  size: number;
  /** File name inside the queue folder (never a full path). */
  stored: string;
}

export interface QueueItem {
  id: string;
  addedAt: string;
  source: 'scan' | 'upload';
  docType: DocType;
  companyId: number | null;
  companyName: string | null;
  department: string | null;
  files: QueueFile[];
  status: QueueStatus;
  error: string | null;
  attempts: number;
  lastTriedAt: string | null;
  uploadedAt: string | null;
  /** What the server created, for job polling and opening the document. */
  documents: { id: number; job_id: number; filename: string; status: DocStatus }[];
}

interface QueueState {
  loaded: boolean;
  owner: string | null;
  items: QueueItem[];
  /** Set while an upload pass is running. */
  busy: boolean;
  /** Last pass could not reach the server. */
  offline: boolean;
}

const queueStore = createStore<QueueState>({ loaded: false, owner: null, items: [], busy: false, offline: false });

export function useQueue(): QueueState {
  return useStore(queueStore);
}

function dir(): Directory {
  return new Directory(Paths.document, 'upload-queue');
}

function indexFile(): File {
  return new File(dir(), 'index.json');
}

function storedFile(name: string): File {
  return new File(dir(), name);
}

let writeChain: Promise<void> = Promise.resolve();

function persist(): Promise<void> {
  const { owner, items } = queueStore.get();
  const body = JSON.stringify({ version: 1, owner, items });
  writeChain = writeChain
    .then(() => {
      const d = dir();
      if (!d.exists) d.create({ intermediates: true, idempotent: true });
      const f = indexFile();
      if (!f.exists) f.create();
      return f.write(body);
    })
    .catch(() => undefined);
  return writeChain;
}

function update(id: string, patch: Partial<QueueItem>): void {
  queueStore.set((s) => ({ ...s, items: s.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  void persist();
}

export async function loadQueue(): Promise<void> {
  let owner: string | null = null;
  let items: QueueItem[] = [];
  try {
    const f = indexFile();
    if (f.exists) {
      const data = JSON.parse(await f.text()) as { owner?: string | null; items?: QueueItem[] };
      owner = data.owner ?? null;
      items = Array.isArray(data.items) ? data.items : [];
    }
  } catch {
    items = [];
  }
  const now = Date.now();
  items = items
    // An upload cut off by closing the app goes back to waiting.
    .map((i) => (i.status === 'uploading' ? { ...i, status: 'waiting' as const } : i))
    .filter((i) => i.status !== 'uploaded' || !i.uploadedAt || now - Date.parse(i.uploadedAt) < KEEP_FINISHED_MS)
    // Drop entries whose files were lost (storage cleared by the system).
    .filter((i) => i.status === 'uploaded' || i.files.every((qf) => storedFile(qf.stored).exists));
  queueStore.set((s) => ({ ...s, loaded: true, owner, items }));
  await persist();
}

/** Items whose files are still on the phone. */
function pending(items: QueueItem[]): QueueItem[] {
  return items.filter((i) => i.status !== 'uploaded');
}

export interface QueueUsage {
  files: number;
  bytes: number;
  ratio: number;
  warn: boolean;
  full: boolean;
}

export function usageOf(items: QueueItem[]): QueueUsage {
  const open = pending(items);
  const files = open.reduce((n, i) => n + i.files.length, 0);
  const bytes = open.reduce((n, i) => n + i.files.reduce((m, f) => m + f.size, 0), 0);
  const ratio = Math.max(files / QUEUE_MAX_FILES, bytes / QUEUE_MAX_BYTES);
  return { files, bytes, ratio, warn: ratio >= QUEUE_WARN_RATIO, full: ratio >= 1 };
}

export function waitingCount(items: QueueItem[]): number {
  return items.filter((i) => i.status === 'waiting' || i.status === 'uploading').length;
}

export class QueueFullError extends Error {}

export interface IncomingFile {
  uri: string;
  name: string;
  mime: string;
  size: number;
}

function extensionOf(name: string, mime: string): string {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(name);
  if (m) return m[1]!.toLowerCase();
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'image/png') return 'png';
  return 'jpg';
}

function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Copies the files into the queue as one document (all pages in one upload) and starts an upload
 * pass. Throws QueueFullError when the cap would be passed.
 */
export async function enqueue(
  files: IncomingFile[],
  meta: { source: 'scan' | 'upload'; docType: DocType; companyId: number | null; companyName: string | null; department: string | null },
): Promise<QueueItem> {
  if (files.length === 0) throw new Error('Nothing to upload.');
  const usage = usageOf(queueStore.get().items);
  const addBytes = files.reduce((n, f) => n + f.size, 0);
  if (usage.files + files.length > QUEUE_MAX_FILES || usage.bytes + addBytes > QUEUE_MAX_BYTES) {
    throw new QueueFullError(
      `The upload queue is full (${QUEUE_MAX_FILES} files or 1 GB). Connect to the office WiFi so waiting files can upload, then add more.`,
    );
  }
  const d = dir();
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  const id = newId();
  const stored: QueueFile[] = [];
  try {
    for (const [n, f] of files.entries()) {
      const name = `${id}-${n + 1}.${extensionOf(f.name, f.mime)}`;
      const target = storedFile(name);
      await new File(f.uri).copy(target);
      stored.push({ name: f.name, mime: f.mime, size: target.size || f.size, stored: name });
    }
  } catch (err) {
    for (const s of stored) deleteStored(s.stored);
    throw new Error(`Could not save the file on the phone: ${(err as Error).message}`);
  }
  const item: QueueItem = {
    id,
    addedAt: new Date().toISOString(),
    ...meta,
    files: stored,
    status: 'waiting',
    error: null,
    attempts: 0,
    lastTriedAt: null,
    uploadedAt: null,
    documents: [],
  };
  queueStore.set((s) => ({ ...s, items: [item, ...s.items] }));
  await persist();
  void processQueue();
  return item;
}

function deleteStored(name: string): void {
  try {
    const f = storedFile(name);
    if (f.exists) f.delete();
  } catch {
    // Already gone.
  }
}

export async function removeItem(id: string): Promise<void> {
  const item = queueStore.get().items.find((i) => i.id === id);
  if (!item || item.status === 'uploading') return;
  item.files.forEach((f) => deleteStored(f.stored));
  queueStore.set((s) => ({ ...s, items: s.items.filter((i) => i.id !== id) }));
  await persist();
}

export function retryItem(id: string): void {
  update(id, { status: 'waiting', error: null });
  void processQueue();
}

export async function clearFinished(): Promise<void> {
  queueStore.set((s) => ({ ...s, items: s.items.filter((i) => i.status !== 'uploaded') }));
  await persist();
}

/** Wipes every queued file (logout, "Clear local queue", another person signing in). */
export async function clearQueue(): Promise<void> {
  try {
    const d = dir();
    if (d.exists) d.delete();
  } catch {
    // Fall through: the index below is rewritten empty either way.
  }
  queueStore.set((s) => ({ ...s, items: [], offline: false }));
  await persist();
}

/** The queue belongs to one person; a different sign-in on this phone starts with an empty queue. */
export async function claimQueue(username: string): Promise<void> {
  const { owner, items } = queueStore.get();
  if (owner && owner !== username && items.length > 0) await clearQueue();
  queueStore.set((s) => ({ ...s, owner: username }));
  await persist();
}

function buildForm(item: QueueItem): FormData {
  const form = new FormData();
  for (const f of item.files) {
    // React Native's FormData takes a { uri, name, type } object for a file part.
    form.append('files', { uri: storedFile(f.stored).uri, name: f.name, type: f.mime } as unknown as Blob);
  }
  form.append('doc_type', item.docType);
  if (item.companyId !== null) form.append('company_id', String(item.companyId));
  if (item.department) form.append('department', item.department);
  // Several files in one queue item are the pages of one multi-page scan (shared/API.md).
  if (item.files.length > 1) form.append('combine_pages', 'true');
  return form;
}

type UploadedListener = () => void;
const uploadedListeners = new Set<UploadedListener>();
/** Called after each successful upload, e.g. to refresh Recent and Needs review. */
export function onUploaded(listener: UploadedListener) {
  uploadedListeners.add(listener);
  return () => uploadedListeners.delete(listener);
}

let running = false;

/**
 * One pass over the waiting items, oldest first, one request at a time. Stops at the first network
 * failure (the server is unreachable, so the rest would fail too) and leaves the items waiting.
 */
export async function processQueue(): Promise<void> {
  if (running) return;
  const session = sessionStore.get();
  if (!session.serverUrl || !session.token) return;
  if (!queueStore.get().items.some((i) => i.status === 'waiting')) return;
  running = true;
  queueStore.set((s) => ({ ...s, busy: true }));
  try {
    for (;;) {
      if (!sessionStore.get().token) break;
      const next = [...queueStore.get().items].reverse().find((i) => i.status === 'waiting');
      if (!next) break;
      update(next.id, { status: 'uploading', attempts: next.attempts + 1, lastTriedAt: new Date().toISOString() });
      try {
        const res = await api.documents.upload(buildForm(next));
        next.files.forEach((f) => deleteStored(f.stored));
        update(next.id, {
          status: 'uploaded',
          error: null,
          uploadedAt: new Date().toISOString(),
          documents: res.documents,
        });
        queueStore.set((s) => ({ ...s, offline: false }));
        uploadedListeners.forEach((l) => l());
      } catch (err) {
        const apiErr = err instanceof ApiError ? err : null;
        if (!apiErr || apiErr.isNetwork || apiErr.status === 401 || apiErr.status >= 500) {
          // Try again later: unreachable server, ended session or a passing server error.
          update(next.id, { status: 'waiting', error: apiErr?.message ?? (err as Error).message });
          queueStore.set((s) => ({ ...s, offline: !!apiErr?.isNetwork }));
          break;
        }
        // The server refused this document (too large, wrong type, role): it will not pass on retry.
        update(next.id, { status: 'failed', error: apiErr.message });
      }
    }
  } finally {
    running = false;
    queueStore.set((s) => ({ ...s, busy: false }));
  }
}
