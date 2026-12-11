/** Enums and labels from docs/SPEC.md. Keep the string values in step with the API. */

export const DOC_TYPES = ['purchase_invoice', 'sales_invoice', 'delivery_challan', 'gst_document'] as const;
export type DocType = (typeof DOC_TYPES)[number];

/** Types a person picks at upload. GST documents come from the app's scan setup only. */
export const UPLOAD_DOC_TYPES = ['purchase_invoice', 'sales_invoice', 'delivery_challan'] as const;

export const DOC_TYPE_LABEL: Record<DocType, string> = {
  purchase_invoice: 'Purchase invoice',
  sales_invoice: 'Sales invoice',
  delivery_challan: 'Delivery challan',
  gst_document: 'GST document',
};

export const DOC_TYPE_SHORT: Record<DocType, string> = {
  purchase_invoice: 'Purchase inv.',
  sales_invoice: 'Sales inv.',
  delivery_challan: 'Challan',
  gst_document: 'GST doc',
};

export const DOC_STATUSES = ['queued', 'processing', 'needs_review', 'complete', 'failed'] as const;
export type DocStatus = (typeof DOC_STATUSES)[number];

export const DOC_STATUS_LABEL: Record<DocStatus, string> = {
  queued: 'Queued',
  processing: 'Processing',
  needs_review: 'Needs review',
  complete: 'Complete',
  failed: 'Failed',
};

export const FLAGS = ['green', 'yellow', 'red'] as const;
export type Flag = (typeof FLAGS)[number];

export const ROLES = ['superadmin', 'accounts', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  superadmin: 'Superadmin',
  accounts: 'Accounts',
  viewer: 'Viewer',
};

export const JOB_STATUSES = ['queued', 'running', 'done', 'failed', 'cancelled'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const JOB_KINDS = ['ocr', 'migrate', 'thumb', 'link'] as const;
export type JobKind = (typeof JOB_KINDS)[number];

export const PARTY_KINDS = ['vendor', 'customer', 'transporter'] as const;
export type PartyKind = (typeof PARTY_KINDS)[number];

/** Fixed field columns of the `fields` table (SPEC "Data model"). */
export const FIELD_NAMES = [
  'vendor_name',
  'vendor_gstin',
  'buyer_name',
  'buyer_gstin',
  'invoice_no',
  'invoice_date',
  'challan_no',
  'challan_date',
  'po_no',
  'supplier_ref',
  'vehicle_no',
  'transporter',
  'received_by',
  'taxable_total',
  'cgst',
  'sgst',
  'igst',
  'grand_total',
  'amount_words',
] as const;
export type FieldName = (typeof FIELD_NAMES)[number];

export type FieldKind = 'text' | 'gstin' | 'date' | 'money' | 'vehicle' | 'number';

export const FIELD_KIND: Record<FieldName, FieldKind> = {
  vendor_name: 'text',
  vendor_gstin: 'gstin',
  buyer_name: 'text',
  buyer_gstin: 'gstin',
  invoice_no: 'number',
  invoice_date: 'date',
  challan_no: 'number',
  challan_date: 'date',
  po_no: 'number',
  supplier_ref: 'text',
  vehicle_no: 'vehicle',
  transporter: 'text',
  received_by: 'text',
  taxable_total: 'money',
  cgst: 'money',
  sgst: 'money',
  igst: 'money',
  grand_total: 'money',
  amount_words: 'text',
};

const BASE_LABEL: Record<FieldName, string> = {
  vendor_name: 'Vendor',
  vendor_gstin: 'Vendor GSTIN',
  buyer_name: 'Buyer',
  buyer_gstin: 'Buyer GSTIN',
  invoice_no: 'Invoice no.',
  invoice_date: 'Invoice date',
  challan_no: 'Challan no.',
  challan_date: 'Challan date',
  po_no: 'PO number',
  supplier_ref: 'Supplier ref.',
  vehicle_no: 'Vehicle no.',
  transporter: 'Transporter',
  received_by: 'Received by',
  taxable_total: 'Taxable value',
  cgst: 'CGST',
  sgst: 'SGST',
  igst: 'IGST',
  grand_total: 'Grand total',
  amount_words: 'Amount in words',
};

/** On a challan the parties are consignor and consignee; the invoice no. is the one written on it. */
const CHALLAN_LABEL: Partial<Record<FieldName, string>> = {
  vendor_name: 'Consignor',
  vendor_gstin: 'Consignor GSTIN',
  buyer_name: 'Consignee',
  buyer_gstin: 'Consignee GSTIN',
  invoice_no: 'Against invoice',
};

/** Unknown names (fields stored in `extra`) are turned into words: "bank_ifsc" -> "Bank ifsc". */
export function fieldLabel(field: string, docType?: DocType): string {
  if (docType === 'delivery_challan' && field in CHALLAN_LABEL) {
    return CHALLAN_LABEL[field as FieldName] as string;
  }
  if (field in BASE_LABEL) return BASE_LABEL[field as FieldName];
  const words = field.replace(/_/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function fieldKind(field: string): FieldKind {
  return (FIELD_KIND as Record<string, FieldKind>)[field] ?? 'text';
}

/** Field order on screens, per document type. Fields not listed follow in API order. */
export const FIELD_ORDER: Record<DocType, FieldName[]> = {
  purchase_invoice: [
    'vendor_name', 'vendor_gstin', 'invoice_no', 'invoice_date', 'buyer_name', 'buyer_gstin',
    'po_no', 'supplier_ref', 'taxable_total', 'cgst', 'sgst', 'igst', 'grand_total', 'amount_words',
  ],
  sales_invoice: [
    'buyer_name', 'buyer_gstin', 'invoice_no', 'invoice_date', 'vendor_name', 'vendor_gstin',
    'po_no', 'supplier_ref', 'taxable_total', 'cgst', 'sgst', 'igst', 'grand_total', 'amount_words',
  ],
  delivery_challan: [
    'vendor_name', 'vendor_gstin', 'challan_no', 'challan_date', 'buyer_name', 'buyer_gstin',
    'invoice_no', 'po_no', 'vehicle_no', 'transporter', 'received_by',
  ],
  gst_document: ['vendor_name', 'vendor_gstin', 'invoice_no', 'invoice_date', 'grand_total'],
};

/** Upload limits from SPEC "Backend API" and "Web dashboard screens". */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export const ACCEPTED_UPLOAD_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const PAGE_SIZE = 25;
