/**
 * The API contract the web dashboard and the Android app expect, as zod schemas.
 * Endpoints and rules come from docs/SPEC.md "REST API"; shapes not fixed there are defined here
 * and listed in shared/API.md so the API can match them. Every response is parsed with these
 * schemas, so a shape mismatch shows as a clear error instead of a broken screen.
 *
 * Conventions: money is a decimal string ("47848.00", never a float); dates are ISO "YYYY-MM-DD";
 * times are ISO 8601 with the server's zone; ids are integers.
 */
import { z } from 'zod';
import {
  DOC_STATUSES,
  DOC_TYPES,
  FLAGS,
  JOB_KINDS,
  JOB_STATUSES,
  PARTY_KINDS,
  ROLES,
} from './constants';

// ---------- primitives ----------

/** Money as a decimal string. A number is accepted and turned into a 2-place string. */
export const decimal = z.union([
  z.string().regex(/^-?\d+(\.\d+)?$/, 'Expected a decimal string'),
  z.number().transform((n) => n.toFixed(2)),
]);
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');
export const isoDateTime = z.string().min(10);
export const id = z.number().int();

export const docType = z.enum(DOC_TYPES);
export const docStatus = z.enum(DOC_STATUSES);
export const flag = z.enum(FLAGS);
export const role = z.enum(ROLES);
export const jobStatus = z.enum(JOB_STATUSES);
export const jobKind = z.enum(JOB_KINDS);
export const partyKind = z.enum(PARTY_KINDS);

export const apiErrorBody = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

export function paged<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    total: z.number().int(),
    page: z.number().int(),
    page_size: z.number().int(),
  });
}

// ---------- auth ----------

export const user = z.object({
  id,
  username: z.string(),
  display_name: z.string(),
  role,
});
export type User = z.infer<typeof user>;

export const loginRequest = z.object({
  username: z.string().trim().min(1, 'Enter your username'),
  password: z.string().min(1, 'Enter your password'),
  /** Shown on the Users screen's session list, e.g. "Chrome on Windows" or "Android app". */
  device: z.string().max(120).optional(),
});
export type LoginRequest = z.infer<typeof loginRequest>;

export const loginResponse = z.object({
  token: z.string().min(1),
  expires_at: isoDateTime,
  user,
});
export type LoginResponse = z.infer<typeof loginResponse>;

// ---------- meta and stats ----------

export const company = z.object({ id, name: z.string(), gstin: z.string().nullable() });
export type Company = z.infer<typeof company>;

export const meta = z.object({
  companies: z.array(company),
  departments: z.array(z.string()),
  server_version: z.string(),
  /** Address phones use, e.g. "http://192.168.10.10:8000"; shown in the footer and the QR code. */
  server_public_url: z.string(),
  /** Legal name for the footer. */
  organisation: z.string(),
});
export type Meta = z.infer<typeof meta>;

export const stats = z.object({
  documents_total: z.number().int(),
  invoices_total: z.number().int(),
  challans_total: z.number().int(),
  needs_review: z.number().int(),
  processing: z.number().int(),
  queued: z.number().int(),
  /** The writable storage location. */
  storage: z
    .object({
      name: z.string(),
      root_path: z.string(),
      free_bytes: z.number(),
      total_bytes: z.number(),
    })
    .nullable(),
  last_backup_at: isoDateTime.nullable(),
});
export type Stats = z.infer<typeof stats>;

export const health = z.object({
  api: z.literal('ok'),
  worker: z.object({ ok: z.boolean(), last_heartbeat: isoDateTime.nullable() }),
  ollama: z.object({ ok: z.boolean() }),
  disks: z.array(
    z.object({ name: z.string(), root_path: z.string(), free_bytes: z.number(), total_bytes: z.number() }),
  ),
});
export type Health = z.infer<typeof health>;

// ---------- documents ----------

export const linkedRef = z.object({
  document_id: id,
  doc_type: docType,
  number: z.string().nullable(),
  date: isoDate.nullable(),
});

export const documentSummary = z.object({
  id,
  doc_type: docType,
  status: docStatus,
  /** Vendor for purchase invoices and challans, buyer for sales invoices. */
  party_name: z.string().nullable(),
  /** Invoice or challan number. */
  number: z.string().nullable(),
  date: isoDate.nullable(),
  grand_total: decimal.nullable(),
  thumb_url: z.string().nullable(),
  uploaded_at: isoDateTime,
  uploaded_by: z.string(),
  flag_counts: z.object({ yellow: z.number().int(), red: z.number().int() }),
  linked: z.array(linkedRef),
  /** Search only: matching text with the hit wrapped in <mark>…</mark>; everything else escaped. */
  snippet: z.string().nullable().optional(),
});
export type DocumentSummary = z.infer<typeof documentSummary>;

export const fieldRead = z.object({
  field: z.string(),
  pass2_value: z.string().nullable(),
  pass3_value: z.string().nullable(),
  final_value: z.string().nullable(),
  flag,
  confidence: z.number().nullable(),
  source: z.enum(['printed', 'handwritten']).nullable(),
  /** Why the field is yellow or red, in plain words, e.g. "Checksum failed". */
  reason: z.string().nullable(),
  /** One-click fix offered by the rules, e.g. the GSTIN from the parties list. */
  suggestion: z.string().nullable(),
  crop_url: z.string().nullable(),
  /** Where the value sits on its page as fractions [x, y, width, height]; used for "Zoom to field". */
  box: z.tuple([z.number(), z.number(), z.number(), z.number()]).nullable().optional(),
  /** 1-based page the value was read from. */
  page: z.number().int().nullable().optional(),
  confirmed_by: z.string().nullable(),
  confirmed_at: isoDateTime.nullable(),
});
export type FieldRead = z.infer<typeof fieldRead>;

export const lineItem = z.object({
  line_no: z.number().int(),
  description: z.string().nullable(),
  hsn: z.string().nullable(),
  qty: decimal.nullable(),
  unit: z.string().nullable(),
  rate: decimal.nullable(),
  amount: decimal.nullable(),
});
export type LineItem = z.infer<typeof lineItem>;

export const documentLink = linkedRef.extend({
  kind: z.enum(['challan_to_invoice', 'invoice_to_po']),
  method: z.enum(['written_reference', 'po_match', 'manual']),
  confirmed_by: z.string().nullable(),
});
export type DocumentLink = z.infer<typeof documentLink>;

export const qtyCompare = z.object({
  description: z.string(),
  unit: z.string().nullable(),
  invoice_qty: decimal.nullable(),
  challan_qty: decimal.nullable(),
  shortfall: decimal.nullable(),
});

export const correction = z.object({
  field: z.string(),
  old_value: z.string().nullable(),
  new_value: z.string().nullable(),
  user: z.string(),
  at: isoDateTime,
});
export type Correction = z.infer<typeof correction>;

export const documentDetail = z.object({
  id,
  doc_type: docType,
  status: docStatus,
  company: company.nullable(),
  department: z.string().nullable(),
  pages: z.number().int(),
  original_filename: z.string().nullable(),
  /** GET this with the bearer token; add ?page=N for page N of a PDF. */
  image_url: z.string(),
  thumb_url: z.string().nullable(),
  uploaded_by: z.string(),
  uploaded_at: isoDateTime,
  completed_at: isoDateTime.nullable(),
  /** Final values by field name (fixed columns plus `extra`). */
  fields: z.record(z.string(), z.string().nullable()),
  field_reads: z.array(fieldRead),
  line_items: z.array(lineItem),
  links: z.array(documentLink),
  qty_compare: z.array(qtyCompare),
  full_text: z.string().nullable(),
  corrections: z.array(correction),
  /** Set when status is "failed". */
  error: z.string().nullable(),
  /** The latest OCR job, for progress while queued or processing. */
  job_id: id.nullable(),
});
export type DocumentDetail = z.infer<typeof documentDetail>;

export const uploadResponse = z.object({
  documents: z.array(
    z.object({ id, filename: z.string(), job_id: id, status: docStatus }),
  ),
});
export type UploadResponse = z.infer<typeof uploadResponse>;

export const fieldChange = z.object({
  field: z.string(),
  value: z.string().nullable(),
  /** confirm: value unchanged, the person checked it; correct: value changed (writes `corrections`). */
  action: z.enum(['confirm', 'correct']),
});
export type FieldChange = z.infer<typeof fieldChange>;

export const patchFieldsRequest = z.object({
  changes: z.array(fieldChange),
  /** Mark the document complete after applying the changes. Refused while a red field remains. */
  complete: z.boolean(),
});
export type PatchFieldsRequest = z.infer<typeof patchFieldsRequest>;

export const job = z.object({
  id,
  document_id: id.nullable(),
  kind: jobKind,
  status: jobStatus,
  attempts: z.number().int(),
  /** Status of the document the job is for, so upload lists can show "Needs review" or "Complete". */
  document_status: docStatus.nullable(),
  /** Free text for the current step, e.g. "Reading 2 of 3". */
  step: z.string().nullable(),
  error: z.string().nullable(),
  priority: z.number().int().default(0),
  created_at: isoDateTime,
  started_at: isoDateTime.nullable(),
  finished_at: isoDateTime.nullable(),
});
export type Job = z.infer<typeof job>;

export const reprocessResponse = z.object({ job_id: id });

// ---------- search ----------

export const SEARCH_SORTS = ['relevance', 'date', 'amount', 'uploaded'] as const;

export const searchParams = z.object({
  q: z.string().optional(),
  type: docType.optional(),
  company_id: z.number().int().optional(),
  department: z.string().optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  vendor: z.string().optional(),
  buyer: z.string().optional(),
  hsn: z.string().optional(),
  min_total: z.string().optional(),
  max_total: z.string().optional(),
  status: docStatus.optional(),
  uploaded_by: z.string().optional(),
  sort: z.enum(SEARCH_SORTS).optional(),
  page: z.number().int().min(1).optional(),
  page_size: z.number().int().min(1).max(100).optional(),
});
export type SearchParams = z.infer<typeof searchParams>;

export const searchResponse = paged(documentSummary);
export type SearchResponse = z.infer<typeof searchResponse>;

export const reviewResponse = z.object({ items: z.array(documentSummary), total: z.number().int() });
export type ReviewResponse = z.infer<typeof reviewResponse>;

// ---------- parties ----------

export const party = z.object({
  id,
  kind: partyKind,
  name: z.string(),
  gstin: z.string().nullable(),
  aliases: z.array(z.string()),
  document_count: z.number().int().default(0),
});
export type Party = z.infer<typeof party>;
export const partiesResponse = z.object({ items: z.array(party), total: z.number().int() });

export const partyInput = z.object({
  kind: partyKind,
  name: z.string().trim().min(1, 'Enter a name'),
  gstin: z.string().trim().toUpperCase().nullable(),
  aliases: z.array(z.string().trim().min(1)),
});
export type PartyInput = z.infer<typeof partyInput>;

// ---------- admin: users ----------

export const adminUser = user.extend({
  is_active: z.boolean(),
  last_login_at: isoDateTime.nullable(),
  active_sessions: z.number().int(),
  locked_until: isoDateTime.nullable(),
});
export type AdminUser = z.infer<typeof adminUser>;
export const adminUsersResponse = z.object({ items: z.array(adminUser) });

export const session = z.object({
  id,
  device: z.string().nullable(),
  created_at: isoDateTime,
  expires_at: isoDateTime,
  last_seen_at: isoDateTime.nullable(),
  revoked: z.boolean(),
});
export type Session = z.infer<typeof session>;
export const sessionsResponse = z.object({ items: z.array(session) });

export const newUserInput = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'At least 3 characters')
    .regex(/^[a-z0-9._-]+$/, 'Lower-case letters, digits, dot, dash or underscore'),
  display_name: z.string().trim().min(1, 'Enter a name'),
  role,
  password: z.string().min(10, 'At least 10 characters'),
});
export type NewUserInput = z.infer<typeof newUserInput>;

export const updateUserInput = z.object({
  display_name: z.string().trim().min(1).optional(),
  role: role.optional(),
  is_active: z.boolean().optional(),
  password: z.string().min(10, 'At least 10 characters').optional(),
});
export type UpdateUserInput = z.infer<typeof updateUserInput>;

// ---------- admin: storage ----------

export const storageLocation = z.object({
  id,
  name: z.string(),
  root_path: z.string(),
  is_active: z.boolean(),
  is_writable: z.boolean(),
  free_bytes: z.number().nullable(),
  total_bytes: z.number().nullable(),
  document_count: z.number().int(),
  checked_at: isoDateTime.nullable(),
});
export type StorageLocation = z.infer<typeof storageLocation>;

export const migration = z.object({
  id,
  source: z.object({ id, name: z.string(), root_path: z.string() }),
  dest: z.object({ id, name: z.string(), root_path: z.string() }),
  status: z.enum(['running', 'paused', 'done', 'failed']),
  done: z.number().int(),
  total: z.number().int(),
  errors: z.number().int(),
  error_samples: z.array(z.string()),
  started_at: isoDateTime,
  eta_seconds: z.number().nullable(),
  /** True once every copied file was verified by SHA-256, so source copies may be removed. */
  verified: z.boolean(),
  source_removed: z.boolean(),
});
export type Migration = z.infer<typeof migration>;

export const healthReport = z.object({
  ran_at: isoDateTime,
  running: z.boolean(),
  total: z.number().int(),
  missing_on_disk: z.number().int(),
  orphan_files: z.number().int(),
  checksum_mismatches: z.number().int(),
  database_bytes: z.number().nullable(),
  problems: z.array(
    z.object({
      document_id: id.nullable(),
      problem: z.enum(['missing_on_disk', 'orphan_file', 'checksum_mismatch']),
      path: z.string(),
    }),
  ),
});
export type HealthReport = z.infer<typeof healthReport>;

export const storageResponse = z.object({
  items: z.array(storageLocation),
  migration: migration.nullable(),
  healthcheck: healthReport.nullable(),
});
export type StorageResponse = z.infer<typeof storageResponse>;

export const storageInput = z.object({
  name: z.string().trim().min(1, 'Enter a name'),
  root_path: z
    .string()
    .trim()
    .regex(/^[A-Za-z]:[\\/]/, 'A Windows folder, e.g. D:\\Scans'),
});
export type StorageInput = z.infer<typeof storageInput>;

export const storageTestResult = z.object({ ok: z.boolean(), message: z.string() });

export const migrateRequest = z.object({
  action: z.enum(['start', 'pause', 'resume', 'remove_source']),
  source_id: id.optional(),
  dest_id: id.optional(),
});
export type MigrateRequest = z.infer<typeof migrateRequest>;

// ---------- admin: models ----------

export const modelSettings = z.object({
  primary_model: z.string(),
  fast_model: z.string().nullable(),
  fast_lane_enabled: z.boolean(),
  /** rapidfuzz score at or above which a name snaps to the master list (SPEC: 85). */
  fuzzy_snap: z.number().int().min(0).max(100),
  /** rapidfuzz score from which a name is yellow instead of red (SPEC: 70). */
  fuzzy_yellow: z.number().int().min(0).max(100),
  /** Allowed difference in rupees for totals arithmetic (SPEC: 1). */
  total_tolerance: decimal,
});
export type ModelSettings = z.infer<typeof modelSettings>;

export const modelsResponse = z.object({
  available: z.array(
    z.object({ name: z.string(), size_bytes: z.number().nullable(), loaded: z.boolean() }),
  ),
  vram_used_bytes: z.number().nullable(),
  vram_total_bytes: z.number().nullable(),
  ollama_ok: z.boolean(),
  settings: modelSettings,
});
export type ModelsResponse = z.infer<typeof modelsResponse>;

export const modelTestResponse = z.object({
  model: z.string(),
  elapsed_ms: z.number(),
  result: z.unknown(),
});

// ---------- admin: queue ----------

export const queueResponse = z.object({
  counts: z.partialRecord(jobStatus, z.number().int()),
  items: z.array(job),
});
export type QueueResponse = z.infer<typeof queueResponse>;

// ---------- admin: templates ----------

/** A field box as fractions of the page: [x, y, width, height], each 0..1. */
export const box = z.tuple([z.number(), z.number(), z.number(), z.number()]).refine(
  ([x, y, w, h]) => x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1.0001 && y + h <= 1.0001,
  'Each box is [x, y, width, height] as fractions of the page (0 to 1)',
);

export const template = z.object({
  id,
  doc_type: docType,
  vendor_gstin: z.string().nullable(),
  name: z.string(),
  is_printed: z.boolean(),
  field_boxes: z.record(z.string(), box),
  sample_url: z.string().nullable(),
});
export type Template = z.infer<typeof template>;
export const templatesResponse = z.object({ items: z.array(template) });

export const templateInput = template.omit({ id: true, sample_url: true }).extend({
  name: z.string().trim().min(1, 'Enter a name'),
});
export type TemplateInput = z.infer<typeof templateInput>;

// ---------- admin: accuracy, audit, backups, downloads ----------

export const accuracyResponse = z.object({
  by_field: z.array(
    z.object({
      field: z.string(),
      documents: z.number().int(),
      auto_pass_rate: z.number(),
      correction_rate: z.number(),
    }),
  ),
  by_week: z.array(
    z.object({
      week_start: isoDate,
      documents: z.number().int(),
      auto_pass_rate: z.number(),
      correction_rate: z.number(),
    }),
  ),
});
export type AccuracyResponse = z.infer<typeof accuracyResponse>;

export const auditEntry = z.object({
  id,
  at: isoDateTime,
  user: z.string().nullable(),
  action: z.string(),
  document_id: id.nullable(),
  detail: z.string().nullable(),
});
export type AuditEntry = z.infer<typeof auditEntry>;
export const auditResponse = paged(auditEntry);

export const backupRun = z.object({
  at: isoDateTime,
  ok: z.boolean(),
  size_bytes: z.number().nullable(),
  target: z.string(),
  message: z.string().nullable(),
});
export type BackupRun = z.infer<typeof backupRun>;

export const backupsResponse = z.object({
  running: z.boolean(),
  target: z.string(),
  schedule: z.string(),
  history: z.array(backupRun),
  restore_steps: z.array(z.string()),
});
export type BackupsResponse = z.infer<typeof backupsResponse>;

export const downloadsResponse = z.object({
  apk: z
    .object({
      filename: z.string(),
      version: z.string(),
      size_bytes: z.number(),
      built_at: isoDateTime,
      url: z.string(),
    })
    .nullable(),
  server_public_url: z.string(),
});
export type DownloadsResponse = z.infer<typeof downloadsResponse>;
