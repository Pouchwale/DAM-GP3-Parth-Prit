/**
 * Typed client for the Invoice DAM API (/api/v1), used by the web dashboard and the Android app.
 * Platform bits are passed in: where the server is, how to read the token, what to do on 401.
 * Every JSON response is checked against its zod schema.
 */
import type { z } from 'zod';
import * as s from './schemas';

export const API_PREFIX = '/api/v1';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }

  /** True when the server could not be reached at all (no WiFi, wrong address, server off). */
  get isNetwork(): boolean {
    return this.status === 0;
  }
}

export interface ApiClientOptions {
  /** Server origin, e.g. "" for same-origin web or "http://192.168.10.10:8000" for the app. */
  baseUrl: () => string;
  getToken: () => string | null | Promise<string | null>;
  /** Called on any 401, after which the request still throws. */
  onUnauthorized?: () => void;
  fetch?: typeof fetch;
}

type Query = Record<string, string | number | boolean | null | undefined>;

interface RequestOptions<T extends z.ZodType | undefined> {
  query?: Query;
  json?: unknown;
  form?: FormData;
  schema?: T;
  signal?: AbortSignal;
}

export function toQueryString(query: Query | undefined): string {
  if (!query) return '';
  const parts: string[] = [];
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return parts.length ? `?${parts.join('&')}` : '';
}

/** Messages people can act on, for errors that carry no message from the server. */
function fallbackMessage(status: number): string {
  if (status === 0) return 'Cannot reach the server. Check you are on the office WiFi.';
  if (status === 401) return 'Your session has ended. Please sign in again.';
  if (status === 403) return 'Your role does not allow this.';
  if (status === 404) return 'Not found. It may have been deleted.';
  if (status === 413) return 'File is larger than 50 MB.';
  if (status === 423) return 'Account locked for 15 minutes after five failed sign-ins.';
  if (status >= 500) return 'The server had a problem. Try again in a minute.';
  return `Request failed (${status}).`;
}

export function createApiClient(options: ApiClientOptions) {
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  /** Turns an API path ("/api/v1/…" or a full URL) into an absolute URL on the configured server. */
  function resolveUrl(path: string): string {
    if (/^https?:\/\//i.test(path)) return path;
    const base = options.baseUrl().replace(/\/+$/, '');
    return `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  }

  async function authHeaders(): Promise<Record<string, string>> {
    const token = await options.getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  async function send(method: string, path: string, opts: RequestOptions<z.ZodType | undefined>) {
    const headers: Record<string, string> = { Accept: 'application/json', ...(await authHeaders()) };
    let body: BodyInit | undefined;
    if (opts.form) {
      body = opts.form;
    } else if (opts.json !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.json);
    }
    let res: Response;
    try {
      res = await doFetch(resolveUrl(`${path}${toQueryString(opts.query)}`), {
        method,
        headers,
        body,
        signal: opts.signal,
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') throw err;
      throw new ApiError(0, 'network', fallbackMessage(0));
    }
    if (res.status === 401) options.onUnauthorized?.();
    if (!res.ok) {
      let code = `http_${res.status}`;
      let message = fallbackMessage(res.status);
      try {
        const parsed = s.apiErrorBody.safeParse(await res.json());
        if (parsed.success) {
          code = parsed.data.error.code;
          message = parsed.data.error.message || message;
        }
      } catch {
        // Body was not JSON; keep the fallback message.
      }
      throw new ApiError(res.status, code, message);
    }
    return res;
  }

  async function request<T extends z.ZodType>(
    method: string,
    path: string,
    opts: RequestOptions<T> & { schema: T },
  ): Promise<z.infer<T>>;
  async function request(method: string, path: string, opts?: RequestOptions<undefined>): Promise<void>;
  async function request(method: string, path: string, opts: RequestOptions<z.ZodType | undefined> = {}) {
    const res = await send(method, path, opts);
    if (!opts.schema) return undefined;
    const data: unknown = res.status === 204 ? null : await res.json();
    const parsed = opts.schema.safeParse(data);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      const where = first ? `${first.path.join('.') || '(root)'}: ${first.message}` : 'unknown';
      throw new ApiError(res.status, 'bad_response', `The server sent an unexpected answer for ${path} (${where}).`);
    }
    return parsed.data;
  }

  /** GET a file (image, crop, CSV, APK) with the token, as a Blob. */
  async function getBlob(path: string, query?: Query, signal?: AbortSignal): Promise<Blob> {
    const res = await send('GET', path, { query, signal });
    return res.blob();
  }

  const P = API_PREFIX;

  return {
    resolveUrl,
    getBlob,
    authHeaders,

    auth: {
      login: (body: s.LoginRequest) => request('POST', `${P}/auth/login`, { json: body, schema: s.loginResponse }),
      logout: () => request('POST', `${P}/auth/logout`),
      me: () => request('GET', `${P}/auth/me`, { schema: s.user }),
    },

    meta: () => request('GET', `${P}/meta`, { schema: s.meta }),
    stats: () => request('GET', `${P}/stats`, { schema: s.stats }),
    health: () => request('GET', `${P}/health`, { schema: s.health }),

    documents: {
      get: (docId: number, signal?: AbortSignal) =>
        request('GET', `${P}/documents/${docId}`, { schema: s.documentDetail, signal }),
      /**
       * Multipart upload. The form carries `files` (one or more), `doc_type`, `company_id`, `department`.
       * Build it per platform: a File on web, { uri, name, type } in React Native.
       */
      upload: (form: FormData, signal?: AbortSignal) =>
        request('POST', `${P}/documents`, { form, schema: s.uploadResponse, signal }),
      patchFields: (docId: number, body: s.PatchFieldsRequest) =>
        request('PATCH', `${P}/documents/${docId}/fields`, { json: body, schema: s.documentDetail }),
      reprocess: (docId: number) =>
        request('POST', `${P}/documents/${docId}/reprocess`, { schema: s.reprocessResponse }),
      remove: (docId: number) => request('DELETE', `${P}/documents/${docId}`),
      link: (docId: number, toDocumentId: number) =>
        request('POST', `${P}/documents/${docId}/links`, {
          json: { to_document_id: toDocumentId },
          schema: s.documentDetail,
        }),
      imagePath: (docId: number) => `${P}/documents/${docId}/image`,
      /** The uploaded file exactly as received (PDF or image), with its original filename. */
      originalPath: (docId: number) => `${P}/documents/${docId}/original`,
      cropPath: (docId: number, field: string) => `${P}/documents/${docId}/crops/${encodeURIComponent(field)}`,
    },

    jobs: {
      get: (jobId: number, signal?: AbortSignal) => request('GET', `${P}/jobs/${jobId}`, { schema: s.job, signal }),
    },

    search: (params: s.SearchParams, signal?: AbortSignal) =>
      request('GET', `${P}/search`, { query: params, schema: s.searchResponse, signal }),
    exportCsv: (params: s.SearchParams) => getBlob(`${P}/search/export.csv`, params),

    review: () => request('GET', `${P}/review`, { schema: s.reviewResponse }),

    parties: {
      list: (query: { q?: string; kind?: string } = {}) =>
        request('GET', `${P}/parties`, { query, schema: s.partiesResponse }),
    },

    admin: {
      users: {
        list: () => request('GET', `${P}/admin/users`, { schema: s.adminUsersResponse }),
        create: (body: s.NewUserInput) =>
          request('POST', `${P}/admin/users`, { json: body, schema: s.adminUser }),
        update: (userId: number, body: s.UpdateUserInput) =>
          request('PATCH', `${P}/admin/users/${userId}`, { json: body, schema: s.adminUser }),
        sessions: (userId: number) =>
          request('GET', `${P}/admin/users/${userId}/sessions`, { schema: s.sessionsResponse }),
        /** Revokes one session, or every session of the user when sessionId is left out. */
        revokeSessions: (userId: number, sessionId?: number) =>
          request('POST', `${P}/admin/users/${userId}/sessions/revoke`, {
            json: sessionId === undefined ? {} : { session_id: sessionId },
          }),
      },
      storage: {
        get: () => request('GET', `${P}/admin/storage`, { schema: s.storageResponse }),
        create: (body: s.StorageInput) =>
          request('POST', `${P}/admin/storage`, { json: body, schema: s.storageLocation }),
        update: (locationId: number, body: Partial<s.StorageInput> & { is_writable?: boolean; is_active?: boolean }) =>
          request('PATCH', `${P}/admin/storage/${locationId}`, { json: body, schema: s.storageLocation }),
        testWrite: (locationId: number) =>
          request('POST', `${P}/admin/storage/${locationId}/test`, { schema: s.storageTestResult }),
        migrate: (body: s.MigrateRequest) =>
          request('POST', `${P}/admin/storage/migrate`, { json: body, schema: s.migration }),
        healthcheck: () =>
          request('POST', `${P}/admin/storage/healthcheck`, { schema: s.healthReport }),
      },
      models: {
        get: () => request('GET', `${P}/admin/models`, { schema: s.modelsResponse }),
        update: (body: Partial<s.ModelSettings>) =>
          request('PATCH', `${P}/admin/models`, { json: body, schema: s.modelsResponse }),
        /** Form carries `file` and `doc_type`. */
        test: (form: FormData) =>
          request('POST', `${P}/admin/models/test`, { form, schema: s.modelTestResponse }),
      },
      queue: {
        list: (status?: string) =>
          request('GET', `${P}/admin/queue`, { query: { status }, schema: s.queueResponse }),
        retry: (jobId: number) => request('POST', `${P}/admin/queue/${jobId}/retry`, { schema: s.job }),
        cancel: (jobId: number) => request('POST', `${P}/admin/queue/${jobId}/cancel`, { schema: s.job }),
        prioritise: (jobId: number) =>
          request('POST', `${P}/admin/queue/${jobId}/prioritise`, { schema: s.job }),
      },
      templates: {
        list: () => request('GET', `${P}/admin/templates`, { schema: s.templatesResponse }),
        create: (body: s.TemplateInput) =>
          request('POST', `${P}/admin/templates`, { json: body, schema: s.template }),
        update: (templateId: number, body: s.TemplateInput) =>
          request('PATCH', `${P}/admin/templates/${templateId}`, { json: body, schema: s.template }),
      },
      parties: {
        create: (body: s.PartyInput) => request('POST', `${P}/admin/parties`, { json: body, schema: s.party }),
        update: (partyId: number, body: s.PartyInput) =>
          request('PATCH', `${P}/admin/parties/${partyId}`, { json: body, schema: s.party }),
        /** Moves documents and aliases of `fromId` onto `intoId`, then removes `fromId`. */
        merge: (fromId: number, intoId: number) =>
          request('POST', `${P}/admin/parties/merge`, { json: { from_id: fromId, into_id: intoId }, schema: s.party }),
      },
      accuracy: (query: { vendor?: string; from?: string; to?: string } = {}) =>
        request('GET', `${P}/admin/accuracy`, { query, schema: s.accuracyResponse }),
      accuracyCsv: (query: { vendor?: string; from?: string; to?: string } = {}) =>
        getBlob(`${P}/admin/accuracy/export.csv`, query),
      audit: (query: { user?: string; action?: string; from?: string; to?: string; document_id?: number; page?: number } = {}) =>
        request('GET', `${P}/admin/audit`, { query, schema: s.auditResponse }),
      auditCsv: (query: { user?: string; action?: string; from?: string; to?: string; document_id?: number } = {}) =>
        getBlob(`${P}/admin/audit/export.csv`, query),
      backups: {
        get: () => request('GET', `${P}/admin/backups`, { schema: s.backupsResponse }),
        run: () => request('POST', `${P}/admin/backups/run`),
      },
      downloads: () => request('GET', `${P}/admin/downloads`, { schema: s.downloadsResponse }),
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
