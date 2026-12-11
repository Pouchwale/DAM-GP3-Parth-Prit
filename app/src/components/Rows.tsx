import {
  DOC_TYPE_LABEL,
  DOC_TYPE_SHORT,
  formatDate,
  formatMoney,
  type DocumentDetail,
  type DocumentSummary,
} from '@dam/shared';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { batchSummary, type Batch } from '../lib/batch';
import { caps, colors, display, fonts, radius, text } from '../theme';
import { AuthedImage } from './AuthedImage';
import { ShadowBox } from './Card';
import { Pill, StatusBadge } from './Pill';

/** "Shikha Trading Co. · 940" */
export function documentTitle(d: { party_name: string | null; number: string | null; doc_type: DocumentSummary['doc_type'] }): string {
  const party = d.party_name ?? DOC_TYPE_LABEL[d.doc_type];
  return d.number ? `${party} · ${d.number}` : party;
}

/** Title for a full document: party for its type, then invoice or challan number. */
export function detailTitle(d: DocumentDetail): string {
  const party = d.doc_type === 'sales_invoice' ? d.fields.buyer_name : d.fields.vendor_name;
  const number = d.doc_type === 'delivery_challan' ? (d.fields.challan_no ?? d.fields.invoice_no) : d.fields.invoice_no;
  return documentTitle({ party_name: party ?? null, number: number ?? null, doc_type: d.doc_type });
}

/** "Purchase invoice · 04/12/2026 · Rs 47,848", or the linked document for a challan. */
export function documentSubtitle(d: DocumentSummary): string {
  const parts: string[] = [DOC_TYPE_LABEL[d.doc_type]];
  if (d.date) parts.push(formatDate(d.date));
  if (d.grand_total) parts.push(`Rs ${formatMoney(d.grand_total)}`);
  else if (d.linked[0]) {
    const l = d.linked[0];
    parts.push(`linked to ${DOC_TYPE_SHORT[l.doc_type].toLowerCase()} ${l.number ?? `#${l.document_id}`}`);
  }
  return parts.join(' · ');
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#x27;': "'" };
function unescape(s: string): string {
  return s.replace(/&(amp|lt|gt|quot|#39|#x27);/g, (m) => ENTITIES[m] ?? m);
}

/** Search snippet: text is escaped by the server and the hit wrapped in <mark>…</mark>. */
export function Snippet({ html }: { html: string }) {
  const parts = html.split(/(<mark>[\s\S]*?<\/mark>)/g).filter(Boolean);
  return (
    <Text numberOfLines={2} style={[text.small, { color: colors.ink }]}>
      {parts.map((p, i) => {
        const m = /^<mark>([\s\S]*)<\/mark>$/.exec(p);
        return m ? (
          <Text key={i} style={{ backgroundColor: colors.yellow, fontFamily: fonts.bodyHeavy }}>
            {unescape(m[1]!)}
          </Text>
        ) : (
          <Text key={i}>{unescape(p.replace(/<[^>]+>/g, ''))}</Text>
        );
      })}
    </Text>
  );
}

/** Document row with thumbnail, title, type/date/total and status badge. Tap opens the document. */
export function DocumentRow({ doc, onPress }: { doc: DocumentSummary; onPress?: () => void }) {
  const open = onPress ?? (() => router.push({ pathname: '/document/[id]', params: { id: String(doc.id) } }));
  const title = documentTitle(doc);
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${documentSubtitle(doc)}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderWidth: 2,
        borderColor: colors.ink,
        borderRadius: radius.md,
        padding: 12,
        backgroundColor: pressed ? colors.yellowTint : colors.white,
      })}
    >
      <AuthedImage path={doc.thumb_url} style={{ width: 44, height: 56 }} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text numberOfLines={1} style={text.bodyStrong}>
          {title}
        </Text>
        <Text numberOfLines={1} style={text.small}>
          {documentSubtitle(doc)}
        </Text>
        {doc.snippet ? <Snippet html={doc.snippet} /> : null}
      </View>
      <StatusBadge status={doc.status} />
    </Pressable>
  );
}

/** Counter card on Home ("Needs review 7"). */
export function StatCard({
  label,
  value,
  shadow = colors.ink,
  onPress,
}: {
  label: string;
  value: string;
  shadow?: string;
  onPress?: () => void;
}) {
  return (
    <ShadowBox
      shadow={shadow}
      onPress={onPress}
      accessibilityLabel={`${label}: ${value}`}
      outerStyle={{ flex: 1 }}
      style={{ padding: 14, gap: 4 }}
    >
      <Text numberOfLines={1} style={caps(12, colors.fg2)}>
        {label}
      </Text>
      <Text style={[display(36), { textTransform: 'none' }]}>{value}</Text>
    </ShadowBox>
  );
}

/** Yellow strip with the batch choice and a Change button (scanner and upload screens). */
export function BatchStrip({ batch, onChange }: { batch: Batch; onChange: () => void }) {
  return (
    <View
      style={{
        backgroundColor: colors.yellow,
        borderBottomWidth: 3,
        borderColor: colors.ink,
        paddingHorizontal: 20,
        paddingVertical: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
      }}
    >
      <Pill label={DOC_TYPE_LABEL[batch.docType]} background={colors.pink} color={colors.white} />
      <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink }}>
        {batchSummary(batch)}
      </Text>
      <Pressable
        onPress={onChange}
        accessibilityRole="button"
        accessibilityLabel="Change document details"
        style={({ pressed }) => ({
          minHeight: 44,
          justifyContent: 'center',
          paddingHorizontal: 12,
          borderWidth: 2,
          borderColor: colors.ink,
          borderRadius: radius.pill,
          backgroundColor: pressed ? colors.yellowTint : colors.white,
        })}
      >
        <Text style={caps(11)}>Change</Text>
      </Pressable>
    </View>
  );
}

/** "Label ........ value" line used in the document field list and Settings. */
export function InfoRow({ label, value, last, onPress }: { label: string; value: string; last?: boolean; onPress?: () => void }) {
  const body = (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 12,
        paddingVertical: 10,
        borderBottomWidth: last ? 0 : 2,
        borderColor: colors.ink,
      }}
    >
      <Text style={[caps(11, colors.fg2), { flexShrink: 0, maxWidth: '45%' }]}>{label}</Text>
      <Text selectable style={[text.bodyStrong, { textAlign: 'right', flexShrink: 1 }]}>
        {value}
      </Text>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`}>
      {body}
    </Pressable>
  );
}
