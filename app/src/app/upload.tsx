/** Bulk upload (AppBulkUpload.html): pick many PDFs and images; each file becomes one document in the queue. */
import { formatBytes, MAX_UPLOAD_BYTES } from '@dam/shared';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { Button, IconButton } from '../components/Button';
import { ShadowBox } from '../components/Card';
import { Icon } from '../components/Icon';
import { BottomBar, goBack, ScreenHeader } from '../components/Layout';
import { BatchStrip } from '../components/Rows';
import { Banner } from '../components/States';
import { Heading, Note } from '../components/Text';
import { Pill } from '../components/Pill';
import { useBatch } from '../lib/batch';
import { errorMessage } from '../lib/query';
import { enqueue, QueueFullError, useQueue, usageOf, type IncomingFile } from '../lib/queue';
import { colors, fonts, radius, text } from '../theme';

const MAX_AT_ONCE = 50;

function mimeOf(name: string, given?: string | null): string | null {
  const lower = name.toLowerCase();
  if (given === 'application/pdf' || lower.endsWith('.pdf')) return 'application/pdf';
  if (given === 'image/png' || lower.endsWith('.png')) return 'image/png';
  if (given === 'image/jpeg' || given === 'image/jpg' || /\.jpe?g$/.test(lower)) return 'image/jpeg';
  return null;
}

function kindLabel(mime: string): string {
  return mime === 'application/pdf' ? 'PDF' : mime === 'image/png' ? 'PNG' : 'JPG';
}

export default function UploadScreen() {
  const batch = useBatch();
  const queue = useQueue();
  const usage = usageOf(queue.items);
  const [files, setFiles] = useState<IncomingFile[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  function add(candidates: { uri: string; name: string; mimeType?: string | null; size?: number | null }[]) {
    const accepted: IncomingFile[] = [];
    const rejected: string[] = [];
    for (const c of candidates) {
      const mime = mimeOf(c.name, c.mimeType);
      const size = c.size ?? new File(c.uri).size;
      if (!mime) rejected.push(`${c.name}: only PDF, JPG and PNG`);
      else if (size > MAX_UPLOAD_BYTES) rejected.push(`${c.name}: larger than 50 MB`);
      else accepted.push({ uri: c.uri, name: c.name, mime, size });
    }
    setFiles((prev) => {
      const known = new Set(prev.map((f) => f.uri));
      const merged = [...prev, ...accepted.filter((f) => !known.has(f.uri))];
      if (merged.length > MAX_AT_ONCE) rejected.push(`Only ${MAX_AT_ONCE} files at once; the rest were left out.`);
      return merged.slice(0, MAX_AT_ONCE);
    });
    setSkipped(rejected);
  }

  async function chooseFiles() {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/jpeg', 'image/png'],
      multiple: true,
      copyToCacheDirectory: true,
    });
    if (!res.canceled) add(res.assets);
  }

  async function chooseGallery() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: MAX_AT_ONCE, quality: 1 });
    if (!res.canceled) {
      add(
        res.assets.map((a, i) => ({
          uri: a.uri,
          name: a.fileName ?? `photo-${i + 1}.${a.mimeType === 'image/png' ? 'png' : 'jpg'}`,
          mimeType: a.mimeType ?? null,
          size: a.fileSize ?? null,
        })),
      );
    }
  }

  async function uploadAll() {
    if (files.length === 0) return;
    setBusy(true);
    let added = 0;
    try {
      for (const f of files) {
        await enqueue([f], {
          source: 'upload',
          docType: batch.docType,
          companyId: batch.companyId,
          companyName: batch.companyName,
          department: batch.department,
        });
        added += 1;
      }
      setFiles([]);
      router.replace('/queue');
    } catch (err) {
      setFiles((prev) => prev.slice(added));
      Alert.alert(
        err instanceof QueueFullError ? 'Upload queue is full' : 'Could not add the files',
        `${added ? `${added} file(s) were added. ` : ''}${errorMessage(err)}`,
      );
    } finally {
      setBusy(false);
    }
  }

  const totalBytes = files.reduce((n, f) => n + f.size, 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.white }}>
      <ScreenHeader colour="blue" back eyebrow="Step 2 of 2 · Upload files" title={'Upload PDFs\nand images'} />
      <BatchStrip batch={batch} onChange={() => router.push({ pathname: '/scan-setup', params: { return: '1' } })} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 20, gap: 14 }}>
        <ShadowBox
          onPress={() => void chooseFiles()}
          background={colors.yellow}
          radius={16}
          offset={6}
          border={3}
          dashed
          accessibilityLabel="Choose files"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}
        >
          <View style={{ width: 52, height: 52, borderRadius: radius.pill, backgroundColor: colors.pink, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="upload" size={24} color={colors.white} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Heading size={22}>Choose files</Heading>
            <Text style={[text.small, { color: colors.ink }]}>
              PDF, JPG, PNG · up to {MAX_AT_ONCE} at once · 50 MB each · from files, gallery or WhatsApp downloads
            </Text>
          </View>
        </ShadowBox>
        <Button title="Pick photos from the gallery" icon="image" variant="secondary" size="md" onPress={() => void chooseGallery()} />

        {skipped.length ? <Banner tone="pink" title="Left out" message={skipped.join('\n')} icon="alert" /> : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Heading size={22}>Selected</Heading>
          <Pill label={`${files.length} file${files.length === 1 ? '' : 's'} · ${formatBytes(totalBytes)}`} size="sm" />
          {files.length ? <Button title="Clear all" variant="ghost" onPress={() => setFiles([])} style={{ marginLeft: 'auto' }} /> : null}
        </View>

        {files.length === 0 ? (
          <Note>No files yet. Choose PDFs or photos of invoices and challans.</Note>
        ) : (
          <View style={{ gap: 8 }}>
            {files.map((f) => {
              const pdf = f.mime === 'application/pdf';
              return (
                <View
                  key={f.uri}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 2, borderColor: colors.ink, borderRadius: radius.md, paddingVertical: 8, paddingLeft: 10, paddingRight: 8 }}
                >
                  <View style={{ width: 40, height: 48, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.ink, backgroundColor: pdf ? colors.blue : colors.yellowTint, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontFamily: fonts.bodyHeavy, fontSize: 11, color: pdf ? colors.white : colors.ink }}>{kindLabel(f.mime)}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text numberOfLines={1} ellipsizeMode="middle" style={text.bodyStrong}>
                      {f.name}
                    </Text>
                    <Text style={text.small}>{pdf ? `PDF · ${formatBytes(f.size)} · 1 document` : `Photo · ${formatBytes(f.size)} · will be flattened`}</Text>
                  </View>
                  <IconButton icon="close" label={`Remove ${f.name}`} onPress={() => setFiles((prev) => prev.filter((x) => x.uri !== f.uri))} />
                </View>
              );
            })}
          </View>
        )}

        <Note>A multi-page PDF is read as one document.</Note>

        {usage.warn ? (
          <Banner
            tone="pink"
            title={usage.full ? 'Upload queue is full' : 'Upload queue nearly full'}
            message={`${usage.files} files (${formatBytes(usage.bytes)}) are waiting on this phone. The limit is 200 files or 1 GB.`}
            icon="alert"
          />
        ) : null}
        <Banner
          title="No office WiFi right now?"
          message="Files wait on the phone and upload by themselves when you are back in range. Reading starts on the server as each one lands."
        />
      </ScrollView>
      <BottomBar>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Cancel" variant="secondary" onPress={goBack} />
          <Button
            title={files.length ? `Upload ${files.length} file${files.length === 1 ? '' : 's'}` : 'Upload'}
            icon="upload"
            grow
            disabled={files.length === 0}
            loading={busy}
            onPress={() => void uploadAll()}
          />
        </View>
      </BottomBar>
    </View>
  );
}
