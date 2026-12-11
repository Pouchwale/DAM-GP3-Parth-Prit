/**
 * Scanner (AppCapture.html, AppCrop, pages list). Steps: take a page, check its corners, repeat for
 * more pages (Multi-page), then the pages list to put them in order, remove any, and submit them as
 * one document to the upload queue.
 *
 * With the ML Kit document scanner in the build (Android APK), ML Kit does the live edge detection,
 * corner adjust and filters. Without it (Expo Go, iPhone during development) the screen shows its
 * own camera, finds the page in each photo and flattens it on the phone (lib/pageDetect).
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
import { CornerAdjust } from '../components/CornerAdjust';
import { Icon } from '../components/Icon';
import { goBack } from '../components/Layout';
import { PageSorter } from '../components/PageSorter';
import { BatchStrip } from '../components/Rows';
import { Banner } from '../components/States';
import { Viewfinder, type ViewfinderHandle } from '../components/Viewfinder';
import { useBatch } from '../lib/batch';
import { preparePage, scanFileName } from '../lib/images';
import { detectPage, warpPage, type Detection, type Quad } from '../lib/pageDetect';
import { errorMessage } from '../lib/query';
import { enqueue, QueueFullError, useQueue, usageOf, type IncomingFile } from '../lib/queue';
import { caps, colors, fonts, radius, text } from '../theme';

type Mode = 'single' | 'multi';
type Stage = 'camera' | 'adjust' | 'pages';

const MODES: { value: Mode; label: string; help: string }[] = [
  { value: 'single', label: 'Single', help: 'One page, one document.' },
  { value: 'multi', label: 'Multi-page', help: 'All pages you take now are one document.' },
];

/** Most pages in one document from the scanner. */
const MAX_PAGES = 30;

/** The ML Kit scanner is native; importing the plugin where it is missing throws, so check first. */
const HAS_ML_KIT = Platform.OS !== 'web' && TurboModuleRegistry.get('DocumentScanner') != null;

export default function ScanScreen() {
  const insets = useSafeAreaInsets();
  const batch = useBatch();
  const queue = useQueue();
  const usage = usageOf(queue.items);
  const [mode, setMode] = useState<Mode>('single');
  const [stage, setStage] = useState<Stage>('camera');
  const [pages, setPages] = useState<IncomingFile[]>([]);
  const [adjust, setAdjust] = useState<{ detection: Detection; corners: Quad } | null>(null);
  const [sorting, setSorting] = useState(false);
  const [auto, setAuto] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [queuedNote, setQueuedNote] = useState<string | null>(null);
  const viewfinder = useRef<ViewfinderHandle>(null);

  const full = mode === 'single' ? pages.length >= 1 : pages.length >= MAX_PAGES;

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

  async function addPages(uris: string[]): Promise<boolean> {
    if (uris.length === 0) return false;
    const room = (mode === 'single' ? 1 : MAX_PAGES) - pages.length;
    const take = uris.slice(0, Math.max(0, room));
    if (take.length < uris.length) {
      Alert.alert(mode === 'single' ? 'Single takes one page' : 'Page limit reached', mode === 'single' ? 'Switch to Multi-page for a document with several pages.' : `A document can have up to ${MAX_PAGES} pages.`);
    }
    if (take.length === 0) return false;
    setBusy(`Preparing ${take.length} page${take.length > 1 ? 's' : ''}…`);
    try {
      const prepared: IncomingFile[] = [];
      for (const [i, uri] of take.entries()) prepared.push(await preparePage(uri, scanFileName(pages.length + i + 1)));
      setPages((p) => [...p, ...prepared]);
      setQueuedNote(null);
      return true;
    } catch (err) {
      Alert.alert('Could not prepare the page', errorMessage(err));
      return false;
    } finally {
      setBusy(null);
    }
  }

  /** Shutter: ML Kit where it exists, otherwise a photo from the in-app camera, then Adjust corners. */
  async function shutter() {
    if (busy) return;
    if (full) {
      setStage('pages');
      return;
    }
    setScannerError(null);
    if (HAS_ML_KIT) {
      await openMlKit();
      return;
    }
    try {
      const uri = await viewfinder.current?.capture();
      if (!uri) return;
      setBusy('Finding the page…');
      const detection = await detectPage(uri);
      setAdjust({ detection, corners: detection.corners });
      setStage('adjust');
    } catch (err) {
      Alert.alert('Could not take the photo', errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function openMlKit() {
    // expo-camera declares the CAMERA permission, so Android needs it granted before ML Kit opens.
    const perm = await Camera.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setScannerError('Camera permission is off. Allow the camera for Invoice DAM in the phone settings.');
      return;
    }
    try {
      const { default: DocumentScanner, ScanDocumentResponseStatus } = await import('react-native-document-scanner-plugin');
      const res = await DocumentScanner.scanDocument({
        maxNumDocuments: mode === 'single' ? 1 : MAX_PAGES - pages.length,
        croppedImageQuality: 100,
      });
      if (res.status === ScanDocumentResponseStatus.Cancel) return;
      if (await addPages(res.scannedImages ?? [])) setStage('pages');
    } catch (err) {
      setScannerError(`The document scanner did not open (${errorMessage(err)}). It needs Google Play services; on a phone without them, use the gallery.`);
    }
  }

  async function keepPage() {
    if (!adjust) return;
    setBusy('Straightening the page…');
    try {
      const flat = await warpPage(adjust.detection, adjust.corners);
      setBusy(null);
      if (await addPages([flat])) {
        setAdjust(null);
        setStage(mode === 'single' ? 'pages' : 'camera');
      }
    } catch (err) {
      Alert.alert('Could not straighten the page', errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  function retake() {
    setAdjust(null);
    setStage('camera');
  }

  async function fromGallery() {
    const room = (mode === 'single' ? 1 : MAX_PAGES) - pages.length;
    if (room <= 0) {
      setStage('pages');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: room > 1, selectionLimit: room });
    if (!res.canceled && (await addPages(res.assets.map((a) => a.uri)))) setStage('pages');
  }

  function chooseMode(next: Mode) {
    if (next === 'single' && pages.length > 1) {
      Alert.alert('Single takes one page', 'Remove pages on the pages list until one is left, or keep Multi-page.');
      return;
    }
    setMode(next);
  }

  async function submit() {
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
      // Files are named in their final order, so the server stores page 1 first.
      const ordered = pages.map((p, i) => ({ ...p, name: scanFileName(i + 1) }));
      await enqueue(ordered, meta);
      setQueuedNote(`Added 1 document (${pages.length} page${pages.length > 1 ? 's' : ''}) to the upload queue.`);
      setPages([]);
      setStage('camera');
    } catch (err) {
      Alert.alert(err instanceof QueueFullError ? 'Upload queue is full' : 'Could not add to the queue', errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  const modeHelp = MODES.find((m) => m.value === mode)?.help;
  const last = pages[pages.length - 1];
  const pageWord = (n: number) => `${n} page${n === 1 ? '' : 's'}`;

  // ---------- middle of the screen ----------
  let middle: React.ReactNode;
  if (stage === 'adjust' && adjust) {
    middle = (
      <CornerAdjust
        uri={adjust.detection.uri}
        width={adjust.detection.width}
        height={adjust.detection.height}
        corners={adjust.corners}
        found={adjust.detection.found}
        onChange={(corners) => setAdjust((a) => (a ? { ...a, corners } : a))}
      />
    );
  } else if (stage === 'pages') {
    middle = (
      <ScrollView style={{ flex: 1 }} scrollEnabled={!sorting} contentContainerStyle={{ padding: 20, gap: 14 }}>
        <Text style={caps(12, colors.yellow)}>
          {pageWord(pages.length)} · one document{pages.length > 1 ? ' · drag to change the order' : ''}
        </Text>
        {pages.length ? (
          <PageSorter pages={pages} onChange={setPages} onDragging={setSorting} />
        ) : (
          <Text style={[text.note, { color: colors.white }]}>No pages yet. Take a photo of the page.</Text>
        )}
        {!full ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title={pages.length ? 'Add page' : 'Take photo'} icon="camera" variant="yellow" size="md" grow onPress={() => setStage('camera')} />
            <Button title="From gallery" icon="image" variant="secondary" size="md" grow onPress={() => void fromGallery()} />
          </View>
        ) : null}
      </ScrollView>
    );
  } else if (HAS_ML_KIT) {
    middle = (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 }}>
        <Icon name="file" size={40} color={colors.white} />
        <Text style={[text.note, { color: colors.white, textAlign: 'center' }]}>
          Tap the yellow button. The scanner finds the page edges, lets you adjust the corners and clean up the page.
        </Text>
      </View>
    );
  } else {
    middle = (
      <Viewfinder
        ref={viewfinder}
        hint={pages.length ? `${pageWord(pages.length)} taken` : undefined}
        auto={auto}
        onAutoChange={setAuto}
        onAutoCapture={() => void shutter()}
        paused={!!busy || full}
      />
    );
  }

  // ---------- bottom controls ----------
  let controls: React.ReactNode;
  if (stage === 'adjust') {
    controls = (
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Button title="Retake" icon="refresh" variant="secondary" grow onPress={retake} disabled={!!busy} />
        <Button title="Keep page" icon="check" variant="yellow" grow onPress={() => void keepPage()} disabled={!!busy} loading={!!busy} />
      </View>
    );
  } else if (stage === 'pages') {
    controls = (
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Button title="Back" icon="back" variant="secondary" onPress={() => setStage('camera')} disabled={!!busy} />
        <Button
          title={busy ? 'Wait…' : `Submit · ${pageWord(pages.length)}`}
          icon="upload"
          variant="yellow"
          grow
          disabled={pages.length === 0 || !!busy}
          loading={!!busy}
          onPress={() => void submit()}
        />
      </View>
    );
  } else {
    controls = (
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }} accessibilityRole="radiogroup">
          {MODES.map((m) => {
            const on = m.value === mode;
            return (
              <Pressable
                key={m.value}
                onPress={() => chooseMode(m.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityHint={m.help}
                style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 2, borderColor: on ? colors.ink : colors.white, backgroundColor: on ? colors.yellow : colors.ink }}
              >
                <Text style={caps(11, on ? colors.ink : colors.white)}>{m.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[text.small, { color: colors.white, textAlign: 'center' }]}>{modeHelp}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Pressable
            onPress={() => (pages.length ? setStage('pages') : void fromGallery())}
            accessibilityRole="button"
            accessibilityLabel={pages.length ? `Show the ${pageWord(pages.length)}` : 'Add pages from the gallery'}
            style={{ width: 52, height: 64, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.white, backgroundColor: colors.yellowTint, alignItems: 'center', justifyContent: 'center' }}
          >
            {last ? <Image source={{ uri: last.uri }} style={{ width: 48, height: 60, borderRadius: radius.sm - 2 }} contentFit="cover" /> : <Icon name="image" size={22} />}
            {pages.length ? (
              <View style={{ position: 'absolute', top: -10, right: -10, minWidth: 24, height: 24, paddingHorizontal: 6, borderRadius: radius.pill, backgroundColor: colors.pink, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: fonts.bodyHeavy, fontSize: 11, color: colors.white }}>{pages.length}</Text>
              </View>
            ) : null}
          </Pressable>

          <ShadowBox
            onPress={() => void shutter()}
            disabled={!!busy}
            shadow={colors.pink}
            offset={6}
            background={colors.yellow}
            radius={radius.pill}
            border={3}
            accessibilityLabel={full ? 'Show the pages' : 'Take photo'}
            style={{ width: 84, height: 84, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name={full ? 'check' : 'camera'} size={34} />
          </ShadowBox>

          <Button title={`Done · ${pages.length}`} icon="check" variant="secondary" disabled={pages.length === 0 || !!busy} onPress={() => setStage('pages')} />
        </View>
      </View>
    );
  }

  const title = stage === 'adjust' ? 'Check the corners' : stage === 'pages' ? 'Pages in order' : `Scan ${DOC_TYPE_LABEL[batch.docType].toLowerCase()}`;

  return (
    <View style={{ flex: 1, backgroundColor: colors.ink }}>
      <StatusBar style="light" />
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 20, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <IconButton icon="back" label="Back to document details" background={colors.yellow} onPress={goBack} />
        <Text style={[caps(12, colors.yellow), { flex: 1 }]} numberOfLines={1}>
          Step 2 of 2 · {title}
        </Text>
        <IconButton icon="cloud" label="Open the upload queue" onPress={() => router.push('/queue')} />
      </View>
      <View style={{ borderTopWidth: 3, borderColor: colors.ink }}>
        <BatchStrip batch={batch} onChange={() => router.push({ pathname: '/scan-setup', params: { return: '1' } })} />
      </View>

      {middle}

      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18 + insets.bottom, gap: 12 }}>
        {queuedNote && stage === 'camera' ? <Banner title="Added" message={`${queuedNote} Take the next one.`} icon="check" /> : null}
        {usage.warn ? (
          <Banner tone="pink" title={usage.full ? 'Upload queue is full' : 'Upload queue nearly full'} message="Connect to the office WiFi so waiting files can upload." icon="alert" />
        ) : null}
        {scannerError ? <Banner tone="pink" title="Scanner problem" message={scannerError} icon="alert" /> : null}
        {controls}
      </View>

      {busy ? (
        <View style={{ position: 'absolute', left: 20, right: 20, top: insets.top + 140 }}>
          <Banner title="Working" message={busy} icon="refresh" />
        </View>
      ) : null}
    </View>
  );
}
