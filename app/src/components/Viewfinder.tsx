/**
 * In-app camera for builds without the ML Kit document scanner (Expo Go, phones without Google Play
 * services, iPhone in development).
 *
 * - Live page outline: about once a second the camera takes a small silent photo and lib/pageFind
 *   looks for the page in it (Expo Go cannot read preview frames directly).
 * - Auto capture: when the page has stayed in the same place for a few looks, the photo is taken.
 * - Torch, and zoom by pinching or with the − / + buttons.
 */
import { CameraView, useCameraPermissions } from 'expo-camera';
import { File } from 'expo-file-system';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Linking, Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { findInFrame, type Quad } from '../lib/pageDetect';
import { quadDistance } from '../lib/pageFind';
import { caps, colors, radius, text } from '../theme';
import { Button } from './Button';
import { Icon } from './Icon';

export interface ViewfinderHandle {
  /** Takes a full-quality photo; resolves to its file uri, or null when the camera is not ready. */
  capture: () => Promise<string | null>;
}

interface Props {
  hint?: string;
  /** Take the photo by itself once the page holds still. */
  auto: boolean;
  onAutoChange: (auto: boolean) => void;
  /** Called when auto capture decides to take the photo; the parent runs its shutter. */
  onAutoCapture: () => void;
  /** Stops the live outline, e.g. while the parent is busy. */
  paused?: boolean;
}

/** Looks in a row with the page in (almost) the same place before auto capture fires. */
const STEADY_LOOKS = 3;
/** Largest corner move between two looks that still counts as "the same place". */
const STEADY_MOVE = 0.035;
const ZOOM_STEP = 0.1;

/** A4 portrait, a little narrower than the preview so the page edges stay in view. */
const GUIDE_ASPECT = 297 / 210;

export const Viewfinder = forwardRef<ViewfinderHandle, Props>(function Viewfinder({ hint, auto, onAutoChange, onAutoCapture, paused }, ref) {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  // Torch, not photo flash: the light stays on so the page can be framed in a dark office.
  const [torch, setTorch] = useState(false);
  const [zoom, setZoom] = useState(0);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [outline, setOutline] = useState<{ corners: Quad; aspect: number } | null>(null);
  const [steady, setSteady] = useState(0);
  const [flashOverlay, setFlashOverlay] = useState(false);

  // A look in progress; a real photo waits for it so the two never overlap.
  const look = useRef<Promise<unknown> | null>(null);
  const autoCapture = useRef(onAutoCapture);
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  useEffect(() => {
    autoCapture.current = onAutoCapture;
  });

  useImperativeHandle(ref, () => ({
    capture: async () => {
      if (!camera.current || !ready) return null;
      await look.current?.catch(() => undefined);
      setFlashOverlay(true);
      setTimeout(() => setFlashOverlay(false), 140);
      const photo = await camera.current.takePictureAsync({ quality: 1, exif: false, shutterSound: true });
      return photo?.uri ?? null;
    },
  }));

  // Live outline and auto capture.
  useEffect(() => {
    if (!ready || paused) return;
    let stopped = false;
    let previous: Quad | null = null;
    let count = 0;
    const lookOnce = async () => {
      const frame = await camera.current?.takePictureAsync({ quality: 0.1, exif: false, shutterSound: false });
      if (!frame) return null;
      try {
        return await findInFrame(frame.uri);
      } finally {
        try {
          new File(frame.uri).delete();
        } catch {
          // a leftover frame in the cache folder is harmless
        }
      }
    };
    const loop = async () => {
      while (!stopped) {
        const started = Date.now();
        try {
          const job = lookOnce();
          look.current = job;
          const found = await job;
          look.current = null;
          if (stopped) return;
          if (found?.found) {
            count = previous && quadDistance(previous, found.corners) < STEADY_MOVE ? count + 1 : 1;
            previous = found.corners;
            setOutline({ corners: found.corners, aspect: found.aspect });
          } else {
            count = 0;
            previous = null;
            setOutline(null);
          }
          setSteady(count);
          if (auto && count >= STEADY_LOOKS) {
            // The parent takes the photo and moves on; if it does not, look again after a pause.
            count = 0;
            previous = null;
            autoCapture.current();
            await new Promise((r) => setTimeout(r, 1500));
            continue;
          }
        } catch {
          look.current = null;
          // The camera can refuse a photo while it refocuses; try again on the next round.
        }
        const wait = 350 - (Date.now() - started);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      }
    };
    void loop();
    return () => {
      stopped = true;
    };
  }, [ready, paused, auto]);

  function onTouchStart(e: GestureResponderEvent) {
    const t = e.nativeEvent.touches;
    if (t.length === 2) pinch.current = { distance: Math.hypot(t[0]!.pageX - t[1]!.pageX, t[0]!.pageY - t[1]!.pageY), zoom };
  }
  function onTouchMove(e: GestureResponderEvent) {
    const t = e.nativeEvent.touches;
    if (t.length !== 2 || !pinch.current || !size.w) return;
    const distance = Math.hypot(t[0]!.pageX - t[1]!.pageX, t[0]!.pageY - t[1]!.pageY);
    const next = pinch.current.zoom + (distance - pinch.current.distance) / (size.w * 1.5);
    setZoom(Math.min(1, Math.max(0, next)));
  }
  function onTouchEnd(e: GestureResponderEvent) {
    if (e.nativeEvent.touches.length < 2) pinch.current = null;
  }

  if (!permission) return <View style={{ flex: 1, backgroundColor: colors.fg2 }} />;

  if (!permission.granted) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: colors.fg2 }}>
        <Icon name="camera" size={40} color={colors.white} />
        <Text style={[text.body, { color: colors.white, textAlign: 'center' }]}>
          Invoice DAM needs the camera to photograph invoices and challans.
        </Text>
        {permission.canAskAgain ? (
          <Button title="Allow camera" icon="camera" variant="yellow" onPress={() => void requestPermission()} />
        ) : (
          <Button title="Open settings" icon="settings" variant="yellow" onPress={() => void Linking.openSettings()} />
        )}
      </View>
    );
  }

  // Largest A4 frame that fits the preview with a margin.
  const guideW = Math.min(size.w * 0.84, (size.h * 0.8) / GUIDE_ASPECT);
  const guideH = guideW * GUIDE_ASPECT;

  // The preview fills the view and crops the photo's overflow ("cover"); map photo fractions to it.
  let points = '';
  if (outline && size.w) {
    const viewAspect = size.w / size.h;
    const shownW = outline.aspect > viewAspect ? size.h * outline.aspect : size.w;
    const shownH = outline.aspect > viewAspect ? size.h : size.w / outline.aspect;
    const ox = (size.w - shownW) / 2;
    const oy = (size.h - shownH) / 2;
    points = outline.corners.map((c) => `${ox + c.x * shownW},${oy + c.y * shownH}`).join(' ');
  }
  const holding = auto && steady >= 2;

  let status = 'Starting camera…';
  if (ready) {
    if (!outline) status = 'Looking for the page…';
    else if (auto) status = holding ? 'Hold still · taking the photo' : 'Page found · hold still';
    else status = 'Page found · tap the yellow button';
  }

  return (
    <View
      style={{ flex: 1, backgroundColor: colors.fg2, overflow: 'hidden' }}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      <CameraView
        ref={camera}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        facing="back"
        flash="off"
        enableTorch={torch}
        zoom={zoom}
        animateShutter={false}
        onCameraReady={() => setReady(true)}
      />

      {size.w > 0 && !outline ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: guideW, height: guideH }}>
            <Corner top left />
            <Corner top right />
            <Corner bottom left />
            <Corner bottom right />
          </View>
        </View>
      ) : null}

      {points ? (
        <Svg width={size.w} height={size.h} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
          <Polygon points={points} fill={colors.pink} fillOpacity={holding ? 0.3 : 0.16} stroke={colors.yellow} strokeWidth={holding ? 6 : 4} strokeLinejoin="round" />
        </Svg>
      ) : null}

      {flashOverlay ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.white, opacity: 0.7 }} /> : null}

      <View pointerEvents="none" style={{ position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center' }}>
        <Text style={[caps(11), pillStyle(outline ? colors.yellow : colors.white)]}>{status}</Text>
      </View>

      <View style={{ position: 'absolute', top: 52, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' }}>
        <Pressable onPress={() => onAutoChange(!auto)} accessibilityRole="switch" accessibilityState={{ checked: auto }} accessibilityLabel="Auto capture" style={pillButton(auto)}>
          <Icon name="camera" size={16} />
          <Text style={caps(11)}>{auto ? 'Auto on' : 'Auto off'}</Text>
        </Pressable>
        <Pressable onPress={() => setTorch((t) => !t)} accessibilityRole="switch" accessibilityState={{ checked: torch }} accessibilityLabel="Light" style={pillButton(torch)}>
          <Icon name="flash" size={16} />
          <Text style={caps(11)}>{torch ? 'Light on' : 'Light off'}</Text>
        </Pressable>
      </View>

      <View style={{ position: 'absolute', bottom: 12, left: 0, right: 0, alignItems: 'center', gap: 8 }}>
        {hint ? (
          <Text pointerEvents="none" style={[caps(11, colors.white), pillStyle(colors.pink)]}>
            {hint}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 4, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.white }}>
          <ZoomButton icon="minus" label="Zoom out" disabled={zoom <= 0} onPress={() => setZoom((z) => Math.max(0, Math.round((z - ZOOM_STEP) * 10) / 10))} />
          <Text style={[caps(11), { minWidth: 76, textAlign: 'center' }]} accessibilityLabel={`Zoom ${Math.round(zoom * 100)} percent`}>
            Zoom {Math.round(zoom * 100)}%
          </Text>
          <ZoomButton icon="plus" label="Zoom in" disabled={zoom >= 1} onPress={() => setZoom((z) => Math.min(1, Math.round((z + ZOOM_STEP) * 10) / 10))} />
        </View>
      </View>
    </View>
  );
});

function ZoomButton({ icon, label, disabled, onPress }: { icon: 'plus' | 'minus'; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.yellow, borderWidth: 2, borderColor: colors.ink, opacity: disabled ? 0.4 : 1 }}
    >
      <Icon name={icon} size={18} />
    </Pressable>
  );
}

function pillButton(on: boolean) {
  return {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: on ? colors.yellow : colors.white,
  };
}

function pillStyle(background: string) {
  return {
    backgroundColor: background,
    borderWidth: 2,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: 14,
    overflow: 'hidden' as const,
  };
}

const ARM = 34;
const THICK = 5;

/** One yellow L-shaped corner of the page guide. */
function Corner({ top, bottom, left, right }: { top?: boolean; bottom?: boolean; left?: boolean; right?: boolean }) {
  return (
    <View
      style={{
        position: 'absolute',
        width: ARM,
        height: ARM,
        ...(top ? { top: -THICK / 2 } : { bottom: -THICK / 2 }),
        ...(left ? { left: -THICK / 2 } : { right: -THICK / 2 }),
        borderColor: colors.yellow,
        borderTopWidth: top ? THICK : 0,
        borderBottomWidth: bottom ? THICK : 0,
        borderLeftWidth: left ? THICK : 0,
        borderRightWidth: right ? THICK : 0,
      }}
    />
  );
}
