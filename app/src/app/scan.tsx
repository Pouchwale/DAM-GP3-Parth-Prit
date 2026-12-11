/**
 * Scanner (AppCapture.html). The ML Kit document scanner (react-native-document-scanner-plugin)
 * provides the live edge detection, corner adjust and filters; this screen holds the batch strip,
 * the mode (single / batch / multi-page), the captured pages and Done. Where ML Kit is not in the
 * build (Expo Go, iPhone during development) the screen shows its own live camera instead, and the
 * server's image prep finds the page edges and flattens the photo.
 */
import { DOC_TYPE_LABEL } from '@dam/shared';
import { Camera } from 'expo-camera';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, usePreventRemove } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, TurboModuleRegistry, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, IconButton } from '../components/Button';
import { ShadowBox } from '../components/Card';
import { Icon } from '../components/Icon';
import { goBack } from '../components/Layout';
import { BatchStrip } from '../components/Rows';
import { Banner } from '../components/States';
import { Viewfinder, type ViewfinderHandle } from '../components/Viewfinder';
import { useBatch } from '../lib/batch';
import { preparePage, scanFileName } from '../lib/images';
import { errorMessage } from '../lib/query';
import { enqueue, QueueFullError, useQueue, usageOf, type IncomingFile } from '../lib/queue';
import { caps, colors, fonts, radius, text } from '../theme';

type Mode = 'single' | 'batch' | 'multi';

const MODES: { value: Mode; label: string; help: string }[] = [
  { value: 'single', label: 'Single', help: 'One page, one document.' },
  { value: 'batch', label: 'Batch', help: 'Several one-page documents in a row; each page is its own document.' },
  { value: 'multi', label: 'Multi-page', help: 'All pages you scan now are one document.' },
];

/** Most pages ML Kit lets a person take in one go. */
const MAX_PAGES = 30;

/** The ML Kit scanner is native; importing the plugin where it is missing throws, so check first. */
const HAS_ML_KIT = Platform.OS !== 'web' && TurboModuleRegistry.get('DocumentScanner') != null;

export default function ScanScreen() {
  const insets = useSafeAreaInsets();
  const batch = useBatch();
  const queue = useQueue();
  const usage = usageOf(queue.items);
  const [mode, setMode] = useState<Mode>('multi');
  const [pages, setPages] = useState<IncomingFile[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [queuedNote, setQueuedNote] = useState<string | null>(null);
  const viewfinder = useRef<ViewfinderHandle>(null);
  const [showPages, setShowPages] = useState(false);

  // Leaving with pages not yet added to the queue asks first.
  usePreventRemove(pages.length > 0 && !busy, ({ repeat }) => {
    Alert.alert('Discard scanned pages?', `${pages.length} page(s) are not added to the upload queue yet.`, [
      { text: 'Keep scanning', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setPages([]);
          repeat();
        },
      },
    ]);
  });

  async function addPages(uris: string[]) {
    if (uris.length === 0) return;
    setBusy(`Preparing ${uris.length} page${uris.length > 1 ? 's' : ''}…`);
    try {
      const start = pages.length;
      const prepared: IncomingFile[] = [];
      for (const [i, uri] of uris.entries()) prepared.push(await preparePage(uri, scanFileName(start + i + 1)));
      setPages((p) => [...p, ...prepared]);
      setQueuedNote(null);
    } catch (err) {
      Alert.alert('Could not prepare the page', errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function openScanner() {
    setScannerError(null);
    // expo-camera declares the CAMERA permission, so Android needs it granted before ML Kit opens.
    const perm = await Camera.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setScannerError('Camera permission is off. Allow the camera for Invoice DAM in Android settings.');
      return;
    }
    if (!HAS_ML_KIT) return;
    try {
      const { default: DocumentScanner, ScanDocumentResponseStatus } = await import('react-native-document-scanner-plugin');
      const res = await DocumentScanner.scanDocument({
        maxNumDocuments: mode === 'single' && pages.length === 0 ? 1 : MAX_PAGES,
        croppedImageQuality: 100,
      });
      if (res.status === ScanDocumentResponseStatus.Cancel) return;
      await addPages(res.scannedImages ?? []);
    } catch (err) {
      setScannerError(
        `The document scanner did not open (${errorMessage(err)}). It needs Google Play services; on a phone without them, use the plain camera below.`,
      );
    }
  }

  /** Shutter of the in-app camera (no ML Kit). */
  async function takePhoto() {
    if (busy) return;
    try {
      const uri = await viewfinder.current?.capture();
      if (uri) await addPages([uri]);
    } catch (err) {
      Alert.alert('Could not take the photo', errorMessage(err));
    }
  }

  async function plainCamera() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setScannerError('Camera permission is off. Allow the camera for Invoice DAM in Android settings.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, exif: false });
    if (!res.canceled) await addPages(res.assets.map((a) => a.uri));
  }

  async function fromGallery() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: true, selectionLimit: MAX_PAGES });
    if (!res.canceled) await addPages(res.assets.map((a) => a.uri));
  }

  async function done() {
    if (pages.length === 0) return;
    setBusy('Adding to the upload queue…');
    const meta = {
      source: 'scan' as const,
      docType: batch.docType,
      companyId: batch.companyId,
      companyName: batch.companyName,
      department: batch.department,
    };
    try {
      const groups = mode === 'multi' ? [pages] : pages.map((p) => [p]);
      for (const g of groups) await enqueue(g, meta);
      const docs = groups.length;
      setPages([]);
      setQueuedNote(
        docs === 1
          ? `Added 1 document (${pages.length} page${pages.length > 1 ? 's' : ''}) to the upload queue.`
          : `Added ${docs} documents to the upload queue.`,
      );
    } catch (err) {
      Alert.alert(err instanceof QueueFullError ? 'Upload queue is full' : 'Could not add to the queue', errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  function removePage(index: number) {
    setPages((p) => p.filter((_, i) => i !== index));
  }

  const modeHelp = MODES.find((m) => m.value === mode)?.help;
  const docCount = mode === 'multi' ? (pages.length ? 1 : 0) : pages.length;

  const pageStrip = (
          <View style={{ gap: 10 }}>
            <Text style={caps(12, colors.yellow)}>
              {pages.length} page{pages.length > 1 ? 's' : ''} · {docCount} document{docCount === 1 ? '' : 's'}
            </Text>
            <ScrollView horizontal contentContainerStyle={{ gap: 14, paddingTop: 10, paddingRight: 10 }}>
              {pages.map((p, i) => (
                <View key={p.uri} style={{ width: 96 }}>
                  <Image
                    source={{ uri: p.uri }}
                    style={{ width: 96, height: 128, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.white, backgroundColor: colors.yellowTint }}
                    contentFit="cover"
                    accessibilityLabel={`Page ${i + 1}`}
                  />
                  <View style={{ position: 'absolute', top: -10, right: -10 }}>
                    <IconButton icon="close" label={`Remove page ${i + 1}`} size={36} onPress={() => removePage(i)} />
                  </View>
                  <Text style={[caps(11, colors.white), { marginTop: 6, textAlign: 'center' }]}>Page {i + 1}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
  );

  const modePills = (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }} accessibilityRole="radiogroup">
      {MODES.map((m) => {
        const on = m.value === mode;
        return (
          <Pressable
            key={m.value}
            onPress={() => setMode(m.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={{
              minHeight: 40,
              justifyContent: 'center',
              paddingHorizontal: 14,
              borderRadius: radius.pill,
              borderWidth: 2,
              borderColor: on ? colors.ink : colors.white,
              backgroundColor: on ? colors.yellow : colors.ink,
            }}
          >
            <Text style={caps(11, on ? colors.ink : colors.white)}>{m.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  const header = (
    <>
      <StatusBar style="light" />
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 20, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <IconButton icon="back" label="Back to document details" background={colors.yellow} onPress={goBack} />
        <Text style={[caps(12, colors.yellow), { flex: 1 }]} numberOfLines={1}>
          Step 2 of 2 · Scan {DOC_TYPE_LABEL[batch.docType].toLowerCase()}
        </Text>
        <IconButton icon="cloud" label="Open the upload queue" onPress={() => router.push('/queue')} />
      </View>
      <View style={{ borderTopWidth: 3, borderColor: colors.ink }}>
        <BatchStrip batch={batch} onChange={() => router.push({ pathname: '/scan-setup', params: { return: '1' } })} />
      </View>
    </>
  );

  const doneButton = (
    <Button
      title={busy ? 'Wait…' : `Done · ${docCount}`}
      icon="check"
      variant="secondary"
      disabled={pages.length === 0 || !!busy}
      loading={!!busy}
      onPress={() => void done()}
    />
  );

  const busyBanner = busy ? (
    <View style={{ position: 'absolute', left: 20, right: 20, bottom: 120 + insets.bottom }}>
      <Banner title="Working" message={busy} icon="refresh" />
    </View>
  ) : null;

  if (!HAS_ML_KIT) {
    const last = pages[pages.length - 1];
    return (
      <View style={{ flex: 1, backgroundColor: colors.ink }}>
        {header}
        {showPages ? (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 16 }}>
            {pages.length > 0 ? pageStrip : <Text style={[text.note, { color: colors.white }]}>No pages yet.</Text>}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Back to camera" icon="camera" variant="yellow" size="md" grow onPress={() => setShowPages(false)} />
              <Button title="From gallery" icon="image" variant="secondary" size="md" grow onPress={() => void fromGallery()} />
            </View>
          </ScrollView>
        ) : (
          <Viewfinder
            ref={viewfinder}
            hint={pages.length ? `${pages.length} page${pages.length > 1 ? 's' : ''} · ${docCount} document${docCount === 1 ? '' : 's'}` : undefined}
          />
        )}

        <View style={{ paddingHorizontal: 20, paddingTop: 12, gap: 12 }}>
          {queuedNote ? <Banner title="Added" message={`${queuedNote} Take the next one.`} icon="check" /> : null}
          {usage.warn ? (
            <Banner
              tone="pink"
              title={usage.full ? 'Upload queue is full' : 'Upload queue nearly full'}
              message="Connect to the office WiFi so waiting files can upload."
              icon="alert"
            />
          ) : null}
          {modePills}
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18 + insets.bottom, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Pressable
            onPress={() => (pages.length ? setShowPages((v) => !v) : void fromGallery())}
            accessibilityRole="button"
            accessibilityLabel={pages.length ? `Show the ${pages.length} pages taken` : 'Add pages from the gallery'}
            style={{ width: 52, height: 64, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.white, backgroundColor: colors.yellowTint, alignItems: 'center', justifyContent: 'center' }}
          >
            {last ? (
              <Image source={{ uri: last.uri }} style={{ width: 48, height: 60, borderRadius: radius.sm - 2 }} contentFit="cover" />
            ) : (
              <Icon name="image" size={22} />
            )}
            {pages.length ? (
              <View style={{ position: 'absolute', top: -10, right: -10, minWidth: 24, height: 24, paddingHorizontal: 6, borderRadius: radius.pill, backgroundColor: colors.pink, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: fonts.bodyHeavy, fontSize: 11, color: colors.white }}>{pages.length}</Text>
              </View>
            ) : null}
          </Pressable>

          <ShadowBox
            onPress={() => (showPages ? setShowPages(false) : void takePhoto())}
            disabled={!!busy}
            shadow={colors.pink}
            offset={6}
            background={colors.yellow}
            radius={radius.pill}
            border={3}
            accessibilityLabel={showPages ? 'Back to the camera' : 'Take photo'}
            style={{ width: 84, height: 84, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="camera" size={34} />
          </ShadowBox>

          {doneButton}
        </View>
        {busyBanner}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.ink }}>
      {header}

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 16 }}>
        {modePills}
        <Text style={[text.note, { color: colors.white, textAlign: 'center' }]}>{modeHelp}</Text>

        {pages.length > 0 ? (
          pageStrip
        ) : (
          <View style={{ alignItems: 'center', gap: 8, paddingVertical: 12 }}>
            <Icon name="file" size={36} color={colors.white} />
            <Text style={[text.note, { color: colors.white, textAlign: 'center' }]}>
              Tap the yellow button. The scanner finds the page edges, lets you adjust the corners and clean up the page.
            </Text>
          </View>
        )}

        {queuedNote ? <Banner title="Added" message={`${queuedNote} Scan the next one.`} icon="check" /> : null}
        {usage.warn ? (
          <Banner
            tone="pink"
            title={usage.full ? 'Upload queue is full' : 'Upload queue nearly full'}
            message="Connect to the office WiFi so waiting files can upload."
            icon="alert"
          />
        ) : null}
        {scannerError ? (
          <View style={{ gap: 10 }}>
            <Banner tone="pink" title="Scanner problem" message={scannerError} icon="alert" />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Plain camera" icon="camera" variant="secondary" size="md" grow onPress={() => void plainCamera()} />
              <Button title="From gallery" icon="image" variant="secondary" size="md" grow onPress={() => void fromGallery()} />
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18 + insets.bottom, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Pressable
          onPress={() => void fromGallery()}
          accessibilityRole="button"
          accessibilityLabel="Add pages from the gallery"
          style={{ width: 52, height: 64, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.white, backgroundColor: colors.yellowTint, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="image" size={22} />
          {pages.length ? (
            <View style={{ position: 'absolute', top: -10, right: -10, minWidth: 24, height: 24, paddingHorizontal: 6, borderRadius: radius.pill, backgroundColor: colors.pink, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.bodyHeavy, fontSize: 11, color: colors.white }}>{pages.length}</Text>
            </View>
          ) : null}
        </Pressable>

        <ShadowBox
          onPress={() => void openScanner()}
          disabled={!!busy}
          shadow={colors.pink}
          offset={6}
          background={colors.yellow}
          radius={radius.pill}
          border={3}
          accessibilityLabel={pages.length ? 'Scan more pages' : 'Open the scanner'}
          style={{ width: 84, height: 84, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name={pages.length ? 'plus' : 'camera'} size={34} />
        </ShadowBox>

        {doneButton}
      </View>
      {busyBanner}
    </View>
  );
}
