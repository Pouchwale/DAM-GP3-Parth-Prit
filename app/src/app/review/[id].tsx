/**
 * Review one document (AppReview.html): red and yellow fields first with their crop, an input,
 * the reason and a one-tap suggestion; OK confirms. All form state comes from shared/src/review.ts.
 * With ?mode=edit every field can be corrected (Edit fields on a finished document).
 */
import {
  ApiError,
  buildChanges,
  checkGstin,
  checkVehicleNo,
  decide,
  displayFieldValue,
  fieldKind,
  fieldLabel,
  initialDraft,
  isDecideError,
  needsPerson,
  progress,
  qk,
  sortForReview,
  toApiValue,
  toInputValue,
  typeValue,
  undo,
  type DocumentDetail,
  type FieldRead,
  type ReviewDraft,
} from '@dam/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native';
import { AuthedImage } from '../../components/AuthedImage';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { TextField } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { BottomBar, goBack, ScreenHeader } from '../../components/Layout';
import { FlagBadge, FlagCounts, Pill } from '../../components/Pill';
import { detailTitle, InfoRow } from '../../components/Rows';
import { Banner, EmptyState, ErrorState, LoadingState } from '../../components/States';
import { errorMessage, useCan } from '../../lib/query';
import { api } from '../../lib/session';
import { caps, colors, text } from '../../theme';

/** Draft covering every field, for edit mode. */
function fullDraft(reads: FieldRead[]): ReviewDraft {
  const draft: ReviewDraft = {};
  for (const r of reads) draft[r.field] = { input: toInputValue(r.field, r.final_value ?? r.pass2_value), decision: 'pending' };
  return draft;
}

function liveHint(field: string, input: string): string | null {
  const v = input.trim();
  if (!v) return null;
  const kind = fieldKind(field);
  if (kind === 'gstin') {
    const res = checkGstin(v);
    return res.ok ? 'GSTIN check digit is correct.' : res.reason;
  }
  if (kind === 'vehicle') return checkVehicleNo(v) ? null : 'Expected like GJ01AB1234';
  return null;
}

export default function ReviewDocumentScreen() {
  const params = useLocalSearchParams<{ id: string; mode?: string }>();
  const docId = Number(params.id);
  const editMode = params.mode === 'edit';
  const queryClient = useQueryClient();
  const canReview = useCan('review');
  const canEdit = useCan('edit');

  const doc = useQuery({ queryKey: qk.document(docId), queryFn: ({ signal }) => api.documents.get(docId, signal), enabled: Number.isFinite(docId) });
  const reviewList = useQuery({ queryKey: qk.review, queryFn: () => api.review(), enabled: canReview && !editMode });

  // The person's edits, tied to the document they belong to; before the first edit the draft comes
  // straight from the reads.
  const [edited, setEdited] = useState<{ docId: number; draft: ReviewDraft } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [showGreen, setShowGreen] = useState(false);
  const baseDraft = useMemo(
    () => (doc.data ? (editMode ? fullDraft(doc.data.field_reads) : initialDraft(doc.data.field_reads)) : null),
    [doc.data, editMode],
  );
  const draft = edited?.docId === docId ? edited.draft : baseDraft;
  const setDraft = (next: ReviewDraft) => setEdited({ docId, draft: next });

  const reads = useMemo(() => (doc.data ? sortForReview(doc.data.field_reads, doc.data.doc_type) : []), [doc.data]);
  const open = editMode ? reads : reads.filter(needsPerson);
  const settled = editMode ? [] : reads.filter((r) => !needsPerson(r));
  const prog = draft ? progress(reads, draft) : null;

  const position = reviewList.data ? reviewList.data.items.findIndex((d) => d.id === docId) : -1;
  const nextId = useMemo(() => {
    const items = reviewList.data?.items ?? [];
    if (items.length === 0) return null;
    const after = position >= 0 ? items.slice(position + 1) : items;
    const candidate = after.find((d) => d.id !== docId) ?? items.find((d) => d.id !== docId);
    return candidate?.id ?? null;
  }, [reviewList.data, position, docId]);

  const save = useMutation({
    mutationFn: async (vars: { body: Parameters<typeof api.documents.patchFields>[1] }) => api.documents.patchFields(docId, vars.body),
    onSuccess: async (updated: DocumentDetail) => {
      queryClient.setQueryData(qk.document(docId), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.review }),
        queryClient.invalidateQueries({ queryKey: qk.searchAll }),
      ]);
    },
  });

  function setField(read: FieldRead, next: ReviewDraft | { error: string }) {
    if (isDecideError(next)) {
      setFieldErrors((e) => ({ ...e, [read.field]: next.error }));
      return;
    }
    setFieldErrors((e) => {
      const rest = { ...e };
      delete rest[read.field];
      return rest;
    });
    setDraft(next);
  }

  function goNext() {
    if (nextId !== null) router.replace({ pathname: '/review/[id]', params: { id: String(nextId) } });
    else router.replace('/review');
  }

  async function onComplete() {
    if (!doc.data || !draft) return;
    let changes;
    try {
      changes = buildChanges(reads, draft);
    } catch (err) {
      Alert.alert('Check the values', errorMessage(err));
      return;
    }
    try {
      await save.mutateAsync({ body: { changes, complete: true } });
      goNext();
    } catch (err) {
      Alert.alert('Not saved', err instanceof ApiError ? err.message : errorMessage(err));
    }
  }

  async function onSaveEdits() {
    if (!doc.data || !draft) return;
    // Typed changes count without pressing OK on each field.
    let working: ReviewDraft = draft;
    const errors: Record<string, string> = {};
    for (const r of reads) {
      const d = working[r.field];
      if (!d || d.decision !== 'pending') continue;
      const parsed = toApiValue(r.field, d.input);
      if ('error' in parsed) {
        errors[r.field] = parsed.error;
        continue;
      }
      if ((parsed.value ?? '') === (r.final_value ?? r.pass2_value ?? '')) continue;
      const res = decide(working, r);
      if (isDecideError(res)) errors[r.field] = res.error;
      else working = res;
    }
    setDraft(working);
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    const changes = buildChanges(reads, working).filter((c) => c.action === 'correct');
    if (changes.length === 0) {
      Alert.alert('Nothing changed', 'Type a new value in a field to correct it.');
      return;
    }
    try {
      await save.mutateAsync({ body: { changes, complete: doc.data.status === 'complete' } });
      goBack();
    } catch (err) {
      Alert.alert('Not saved', errorMessage(err));
    }
  }

  const counts = {
    green: reads.filter((r) => r.flag === 'green').length,
    yellow: reads.filter((r) => r.flag === 'yellow').length,
    red: reads.filter((r) => r.flag === 'red').length,
  };
  const eyebrow = editMode
    ? 'Edit fields'
    : position >= 0 && reviewList.data
      ? `Review ${position + 1} of ${reviewList.data.total}`
      : 'Review';

  let body: ReactNode;
  if (!(editMode ? canEdit : canReview)) {
    body = <EmptyState title="Not for your role" message="Only the accounts team can confirm or correct fields." icon="review" />;
  } else if (doc.isPending || (doc.data && !draft)) {
    body = <LoadingState label="Loading fields…" />;
  } else if (doc.isError) {
    body = <ErrorState error={doc.error} onRetry={() => void doc.refetch()} retrying={doc.isRefetching} />;
  } else if (doc.data && draft) {
    const d = doc.data;
    body = (
      <>
        {d.status === 'queued' || d.status === 'processing' ? (
          <Banner title="Still reading" message="The server is still reading this document. Fields may change when it finishes." icon="refresh" />
        ) : null}
        {d.status === 'failed' ? <Banner tone="pink" title="Reading failed" message={d.error ?? 'The reader could not read this document.'} icon="alert" /> : null}
        {!editMode && open.length === 0 ? (
          <EmptyState title="Nothing to check" message="Every field passed the rules. Mark it complete to file it." icon="check" />
        ) : null}
        {open.map((r) => (
          <FieldCard
            key={r.field}
            read={r}
            docType={d.doc_type}
            input={draft[r.field]?.input ?? ''}
            decision={draft[r.field]?.decision ?? 'pending'}
            error={fieldErrors[r.field] ?? null}
            onType={(t) => setField(r, typeValue(draft, r, t))}
            onOk={() => setField(r, decide(draft, r))}
            onUse={(s) => setField(r, decide(draft, r, toInputValue(r.field, s)))}
            onUndo={() => setField(r, undo(draft, r))}
            editMode={editMode}
          />
        ))}
        {settled.length > 0 ? (
          <View style={{ gap: 6 }}>
            <Pressable
              onPress={() => setShowGreen((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showGreen }}
              style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <Text style={caps(12, colors.fg2)}>
                {settled.length} green field{settled.length === 1 ? '' : 's'} auto-accepted · tap to {showGreen ? 'hide' : 'see'}
              </Text>
              <Icon name={showGreen ? 'up' : 'down'} size={16} color={colors.fg2} />
            </Pressable>
            {showGreen ? (
              <View>
                {settled.map((r, i) => (
                  <InfoRow
                    key={r.field}
                    label={fieldLabel(r.field, d.doc_type)}
                    value={displayFieldValue(r.field, r.final_value ?? r.pass2_value)}
                    last={i === settled.length - 1}
                  />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </>
    );
  }

  const busy = save.isPending;
  const pendingLeft = prog ? prog.total - prog.done : 0;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.white }} behavior="height">
      <ScreenHeader
        colour="orange"
        back
        eyebrow={eyebrow}
        titleSize={28}
        title={doc.data ? detailTitle(doc.data) : 'Review'}
        right={doc.data ? <FlagCounts {...counts} /> : null}
      />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
        {body}
        {doc.data ? (
          <Button
            title="Open the full page"
            icon="file"
            variant="secondary"
            size="md"
            onPress={() => router.push({ pathname: '/document/[id]', params: { id: String(docId) } })}
          />
        ) : null}
      </ScrollView>
      <BottomBar>
        {!editMode && prog && !prog.canComplete ? (
          <Text style={[text.small, { color: colors.ink }]}>
            {pendingLeft} field{pendingLeft === 1 ? '' : 's'} left to confirm
            {prog.pendingRed.length ? ` · ${prog.pendingRed.length} red must be corrected or confirmed` : ''}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {editMode ? (
            <>
              <Button title="Cancel" variant="secondary" onPress={goBack} />
              <Button title="Save changes" icon="check" grow loading={busy} disabled={!draft} onPress={() => void onSaveEdits()} />
            </>
          ) : (
            <>
              <Button title={nextId !== null ? 'Skip' : 'Back'} variant="secondary" onPress={nextId !== null ? goNext : goBack} disabled={busy} />
              <Button
                title={nextId !== null ? 'Mark complete · next' : 'Mark complete'}
                grow
                loading={busy}
                disabled={!prog?.canComplete || !doc.data || doc.data.status === 'complete'}
                onPress={() => void onComplete()}
              />
            </>
          )}
        </View>
      </BottomBar>
    </KeyboardAvoidingView>
  );
}

function FieldCard({
  read,
  docType,
  input,
  decision,
  error,
  onType,
  onOk,
  onUse,
  onUndo,
  editMode,
}: {
  read: FieldRead;
  docType: DocumentDetail['doc_type'];
  input: string;
  decision: 'pending' | 'confirmed' | 'corrected';
  error: string | null;
  onType: (t: string) => void;
  onOk: () => void;
  onUse: (suggestion: string) => void;
  onUndo: () => void;
  editMode: boolean;
}) {
  const label = fieldLabel(read.field, docType);
  const shadow = read.flag === 'red' ? colors.pink : read.flag === 'yellow' ? colors.yellow : colors.ink;
  const decided = decision !== 'pending';
  const hint = liveHint(read.field, input);
  const kind = fieldKind(read.field);
  const suggestion = read.suggestion && !decided ? displayFieldValue(read.field, read.suggestion) : null;
  const cropPath = read.crop_url;

  return (
    <Card shadow={shadow} offset={5}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <FlagBadge flag={read.flag} />
        <Text style={[caps(13), { flex: 1 }]} numberOfLines={2}>
          {label}
        </Text>
        {read.source === 'handwritten' ? <Pill label="Handwritten" size="sm" background={colors.yellowTint} /> : null}
      </View>
      {cropPath ? (
        <AuthedImage path={cropPath} style={{ width: '100%', height: 64 }} contentFit="contain" fallbackLabel="Crop not available" accessibilityLabel={`Crop of ${label}`} />
      ) : null}
      <TextField
        big
        value={input}
        onChangeText={onType}
        accessibilityLabel={label}
        error={error}
        hint={hint ?? undefined}
        editable={!decided}
        autoCapitalize={kind === 'gstin' || kind === 'vehicle' ? 'characters' : 'sentences'}
        autoCorrect={false}
        keyboardType={kind === 'money' ? 'decimal-pad' : 'default'}
        placeholder={kind === 'date' ? 'dd/mm/yyyy' : 'Empty'}
        returnKeyType="done"
        onSubmitEditing={decided ? undefined : onOk}
        right={
          decided ? (
            <Button title="Undo" variant="secondary" size="md" onPress={onUndo} />
          ) : editMode ? null : (
            <Button title={read.flag === 'red' ? 'Confirm' : 'OK'} variant="yellow" size="md" onPress={onOk} accessibilityLabel={`Confirm ${label}`} />
          )
        }
      />
      {decided ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="check" size={16} />
          <Text style={[text.bodyStrong]}>{decision === 'corrected' ? 'Corrected' : 'Confirmed as read'}</Text>
        </View>
      ) : null}
      {read.reason ? <Text style={text.note}>{read.reason}</Text> : null}
      {suggestion ? <Button title={`Use ${suggestion}`} size="md" onPress={() => onUse(read.suggestion!)} /> : null}
    </Card>
  );
}
