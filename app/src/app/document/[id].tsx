/**
 * Document (AppDocument.html): pinch-zoom page, chips (date, PO, linked documents), grand total,
 * fields, line items, history, full text; Edit fields and Share when the role allows.
 */
import {
  DOC_STATUS_LABEL,
  DOC_TYPE_LABEL,
  DOC_TYPE_SHORT,
  FIELD_ORDER,
  displayFieldValue,
  fieldLabel,
  formatDate,
  formatDateTime,
  formatMoney,
  LIVE_STATUSES,
  qk,
  type DocumentDetail,
} from '@dam/shared';
import { useQuery } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { AuthedImage } from '../../components/AuthedImage';
import { Button, IconButton } from '../../components/Button';
import { Card } from '../../components/Card';
import { BottomNav, ScreenHeader } from '../../components/Layout';
import { Pill } from '../../components/Pill';
import { detailTitle, InfoRow } from '../../components/Rows';
import { Banner, ErrorState, LoadingState } from '../../components/States';
import { Heading } from '../../components/Text';
import { ZoomableImage } from '../../components/ZoomableImage';
import { errorMessage, useCan } from '../../lib/query';
import { authHeaders, api, serverUrlFor } from '../../lib/session';
import { caps, colors, display, radius, text } from '../../theme';

/** Shown in the total card instead of the field list. */
const TOTAL_FIELDS = new Set(['grand_total', 'taxable_total', 'cgst', 'sgst', 'igst']);

function pagePath(d: DocumentDetail, page: number): string {
  if (page <= 1) return d.image_url;
  return `${d.image_url}${d.image_url.includes('?') ? '&' : '?'}page=${page}`;
}

function orderedFields(d: DocumentDetail): string[] {
  const order: string[] = FIELD_ORDER[d.doc_type];
  const rest = Object.keys(d.fields).filter((f) => !order.includes(f)).sort();
  return [...order, ...rest].filter((f) => !TOTAL_FIELDS.has(f) && d.fields[f] !== null && d.fields[f] !== undefined && d.fields[f] !== '');
}

export default function DocumentScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const docId = Number(params.id);
  const canEdit = useCan('edit');
  const canReview = useCan('review');
  const canDownload = useCan('download');
  const [page, setPage] = useState(1);
  const [showText, setShowText] = useState(false);
  const [openCrop, setOpenCrop] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  const doc = useQuery({
    queryKey: qk.document(docId),
    queryFn: ({ signal }) => api.documents.get(docId, signal),
    enabled: Number.isFinite(docId),
    // Keep the page fresh while the server is still reading it.
    refetchInterval: (q) => (q.state.data && LIVE_STATUSES.has(q.state.data.status) ? 4000 : false),
  });

  async function share(d: DocumentDetail) {
    setSharing(true);
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this phone.');
      const folder = new Directory(Paths.cache, 'share');
      if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
      const target = new File(folder, `document-${d.id}-page-${page}.jpg`);
      const file = await File.downloadFileAsync(serverUrlFor(pagePath(d, page)), target, { headers: authHeaders(), idempotent: true });
      await Sharing.shareAsync(file.uri, { mimeType: 'image/jpeg', dialogTitle: detailTitle(d) });
    } catch (err) {
      Alert.alert('Could not share', errorMessage(err));
    } finally {
      setSharing(false);
    }
  }

  if (!doc.data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.white }}>
        <ScreenHeader colour="blue" back eyebrow="Document" title="Document" titleSize={28} />
        <View style={{ padding: 20, flex: 1 }}>
          {doc.isError ? (
            <ErrorState error={doc.error} onRetry={() => void doc.refetch()} retrying={doc.isRefetching} />
          ) : (
            <LoadingState label="Loading the document…" />
          )}
        </View>
        <BottomNav />
      </View>
    );
  }

  const d = doc.data;
  const readsByField = new Map(d.field_reads.map((r) => [r.field, r]));
  const total = d.fields.grand_total ?? null;
  const taxLine = [
    d.fields.taxable_total ? `Taxable ${formatMoney(d.fields.taxable_total)}` : null,
    d.fields.igst
      ? `IGST ${formatMoney(d.fields.igst)}`
      : [d.fields.cgst ? `CGST ${formatMoney(d.fields.cgst)}` : null, d.fields.sgst ? `SGST ${formatMoney(d.fields.sgst)}` : null]
          .filter(Boolean)
          .join(' · ') || null,
  ].filter(Boolean);
  const date = d.doc_type === 'delivery_challan' ? (d.fields.challan_date ?? null) : (d.fields.invoice_date ?? null);
  const fields = orderedFields(d);
  const editTarget = d.status === 'needs_review' && canReview ? { id: String(d.id) } : { id: String(d.id), mode: 'edit' };
  const lastConfirm = d.field_reads
    .filter((r) => r.confirmed_at && r.confirmed_by)
    .sort((a, b) => (a.confirmed_at! < b.confirmed_at! ? 1 : -1))[0];

  return (
    <View style={{ flex: 1, backgroundColor: colors.white }}>
      <ScreenHeader
        colour="blue"
        back
        eyebrow={`${DOC_TYPE_LABEL[d.doc_type]} · ${DOC_STATUS_LABEL[d.status].toLowerCase()}`}
        title={detailTitle(d)}
        titleSize={28}
        right={canDownload ? <IconButton icon="share" label="Share image" onPress={() => void share(d)} disabled={sharing} /> : null}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <ZoomableImage
          path={pagePath(d, page)}
          accessibilityLabel={`Page ${page} of ${d.pages}`}
          style={{ height: 300, backgroundColor: colors.yellowTint, borderBottomWidth: 3, borderColor: colors.ink }}
        />
        <View style={{ paddingHorizontal: 20, paddingTop: 16, gap: 14 }}>
          {d.pages > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
              <Text style={caps(11, colors.fg2)}>Page</Text>
              {Array.from({ length: d.pages }, (_, i) => i + 1).map((p) => (
                <Pill
                  key={p}
                  label={String(p)}
                  background={p === page ? colors.ink : colors.white}
                  color={p === page ? colors.white : colors.ink}
                  onPress={() => setPage(p)}
                  accessibilityLabel={`Page ${p}`}
                />
              ))}
            </ScrollView>
          ) : null}

          {LIVE_STATUSES.has(d.status) ? (
            <Banner title="Reading" message="The server is reading this document. Fields appear here when it finishes." icon="refresh" />
          ) : null}
          {d.status === 'failed' ? <Banner tone="pink" title="Reading failed" message={d.error ?? 'The reader could not read this document.'} icon="alert" /> : null}
          {d.status === 'needs_review' && canReview ? (
            <Button
              title="Review flagged fields"
              icon="review"
              variant="yellow"
              onPress={() => router.push({ pathname: '/review/[id]', params: { id: String(d.id) } })}
            />
          ) : null}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {date ? <Pill label={formatDate(date)} /> : null}
            {d.fields.po_no ? <Pill label={`PO ${d.fields.po_no}`} /> : null}
            {d.links.map((l) => (
              <Pill
                key={`${l.kind}-${l.document_id}`}
                label={`${DOC_TYPE_SHORT[l.doc_type]} ${l.number ?? `#${l.document_id}`}`}
                background={colors.blue}
                color={colors.white}
                onPress={() => router.push({ pathname: '/document/[id]', params: { id: String(l.document_id) } })}
                accessibilityLabel={`Open linked ${DOC_TYPE_LABEL[l.doc_type]} ${l.number ?? ''}`}
              />
            ))}
          </View>

          {total ? (
            <Card background={colors.yellow} offset={5} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
              <View style={{ gap: 2, flexShrink: 1 }}>
                <Text style={caps(11)}>Grand total</Text>
                <Text style={[display(36), { textTransform: 'none' }]} adjustsFontSizeToFit numberOfLines={1}>
                  Rs {formatMoney(total)}
                </Text>
              </View>
              {taxLine.length ? <Text style={[text.small, { color: colors.ink, textAlign: 'right', flexShrink: 1 }]}>{taxLine.join('\n')}</Text> : null}
            </Card>
          ) : null}

          <View>
            {fields.map((f, i) => {
              const read = readsByField.get(f);
              const crop = read?.crop_url ?? null;
              return (
                <View key={f}>
                  <InfoRow
                    label={fieldLabel(f, d.doc_type)}
                    value={displayFieldValue(f, d.fields[f])}
                    last={i === fields.length - 1 && openCrop !== f}
                    onPress={crop ? () => setOpenCrop((c) => (c === f ? null : f)) : undefined}
                  />
                  {openCrop === f && crop ? (
                    <View style={{ paddingVertical: 8, borderBottomWidth: 2, borderColor: colors.ink }}>
                      <AuthedImage path={crop} style={{ width: '100%', height: 72 }} contentFit="contain" accessibilityLabel={`Crop of ${fieldLabel(f, d.doc_type)}`} />
                    </View>
                  ) : null}
                </View>
              );
            })}
            {d.company ? <InfoRow label="Company" value={d.company.name} /> : null}
            {d.department ? <InfoRow label="Department" value={d.department} /> : null}
            <InfoRow label="Uploaded" value={`${d.uploaded_by} · ${formatDateTime(d.uploaded_at)}`} last={!lastConfirm && !d.completed_at} />
            {lastConfirm ? (
              <InfoRow label="Confirmed by" value={`${lastConfirm.confirmed_by} · ${formatDateTime(lastConfirm.confirmed_at)}`} last={!d.completed_at} />
            ) : null}
            {d.completed_at ? <InfoRow label="Completed" value={formatDateTime(d.completed_at)} last /> : null}
          </View>

          {d.line_items.length ? (
            <View style={{ gap: 8 }}>
              <Heading size={22}>Line items</Heading>
              {d.line_items.map((li) => (
                <View key={li.line_no} style={{ borderWidth: 2, borderColor: colors.ink, borderRadius: radius.md, padding: 10, gap: 2 }}>
                  <Text style={text.bodyStrong}>
                    {li.line_no}. {li.description ?? 'Item'}
                  </Text>
                  <Text style={text.small}>
                    {[
                      li.hsn ? `HSN ${li.hsn}` : null,
                      li.qty ? `${formatMoney(li.qty)}${li.unit ? ` ${li.unit}` : ''}` : null,
                      li.rate ? `× ${formatMoney(li.rate)}` : null,
                      li.amount ? `= Rs ${formatMoney(li.amount)}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {d.qty_compare.length ? (
            <View style={{ gap: 8 }}>
              <Heading size={22}>Invoiced vs delivered</Heading>
              {d.qty_compare.map((c, i) => (
                <InfoRow
                  key={`${c.description}-${i}`}
                  label={c.description}
                  value={`Inv ${c.invoice_qty ? formatMoney(c.invoice_qty) : '—'} · Del ${c.challan_qty ? formatMoney(c.challan_qty) : '—'}${c.unit ? ` ${c.unit}` : ''}${c.shortfall && Number(c.shortfall) !== 0 ? ` · short ${formatMoney(c.shortfall)}` : ''}`}
                  last={i === d.qty_compare.length - 1}
                />
              ))}
            </View>
          ) : null}

          {d.corrections.length ? (
            <View style={{ gap: 8 }}>
              <Heading size={22}>History</Heading>
              {d.corrections.map((c, i) => (
                <View key={`${c.field}-${c.at}-${i}`} style={{ gap: 2, paddingVertical: 6, borderBottomWidth: i === d.corrections.length - 1 ? 0 : 2, borderColor: colors.ink }}>
                  <Text style={text.bodyStrong}>
                    {fieldLabel(c.field, d.doc_type)}: {displayFieldValue(c.field, c.old_value)} → {displayFieldValue(c.field, c.new_value)}
                  </Text>
                  <Text style={text.small}>
                    {c.user} · {formatDateTime(c.at)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {showText ? (
            <Card shadow={colors.ink} gap={6}>
              <Text style={caps(11, colors.fg2)}>Full text</Text>
              <Text selectable style={text.body}>
                {d.full_text || 'No text was read from this document.'}
              </Text>
            </Card>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title={showText ? 'Hide text' : 'Full text'} variant="secondary" size="md" grow onPress={() => setShowText((v) => !v)} />
            {canEdit ? (
              <Button
                title="Edit fields"
                icon="edit"
                variant="secondary"
                size="md"
                grow
                disabled={LIVE_STATUSES.has(d.status) || d.field_reads.length === 0}
                onPress={() => router.push({ pathname: '/review/[id]', params: editTarget })}
              />
            ) : null}
          </View>
          {d.original_filename ? <Text style={text.small}>Original file: {d.original_filename}</Text> : null}
        </View>
      </ScrollView>
      <BottomNav />
    </View>
  );
}
