import type { DocumentDetail } from '@dam/shared';

/** "Vendor · Inv 1234": vendor for purchase invoices and challans (consignor), buyer for sales invoices. */
export function docTitle(doc: Pick<DocumentDetail, 'doc_type' | 'fields'>) {
  const f = doc.fields;
  const party = (doc.doc_type === 'sales_invoice' ? f.buyer_name : f.vendor_name) ?? 'Unknown party';
  const no = doc.doc_type === 'delivery_challan' ? f.challan_no : f.invoice_no;
  const prefix = doc.doc_type === 'delivery_challan' ? 'Challan' : 'Inv';
  return no ? `${party} · ${prefix} ${no}` : party;
}
