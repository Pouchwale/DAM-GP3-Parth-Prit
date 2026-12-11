/**
 * In-app camera for builds without the ML Kit document scanner (Expo Go, phones without Google Play
 * services, iPhone in development). Live preview with a page guide and flash; the worker on the
 * server finds the page edges and flattens the photo (SPEC "Image prep"), so a straight, full-page
 * photo is all this needs to take.
 */
import { CameraView, useCameraPermissions, type FlashMode } from 'expo-camera';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { caps, colors, radius, text } from '../theme';
import { Button } from './Button';
import { Icon } from './Icon';

export interface ViewfinderHandle {
  /** Takes a full-quality photo; resolves to its file uri, or null when the camera is not ready. */
  capture: () => Promise<string | null>;
}

const FLASH_ORDER: FlashMode[] = ['auto', 'on', 'off'];
const FLASH_LABEL: Record<string, string> = { auto: 'Flash auto', on: 'Flash on', off: 'Flash off' };

/** A4 portrait, a little narrower than the preview so the page edges stay in view. */
const GUIDE_ASPECT = 297 / 210;

export const Viewfinder = forwardRef<ViewfinderHandle, { hint?: string }>(function Viewfinder({ hint }, ref) {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [flash, setFlash] = useState<FlashMode>('auto');
  const [size, setSize] = useState({ w: 0, h: 0 });

  useImperativeHandle(ref, () => ({
    capture: async () => {
      if (!camera.current || !ready) return null;
      const photo = await camera.current.takePictureAsync({ quality: 1, exif: false, shutterSound: true });
      return photo?.uri ?? null;
    },
  }));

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
  const maxW = size.w * 0.84;
  const maxH = size.h * 0.8;
  const guideW = Math.min(maxW, maxH / GUIDE_ASPECT);
  const guideH = guideW * GUIDE_ASPECT;

  return (
    <View
      style={{ flex: 1, backgroundColor: colors.fg2, overflow: 'hidden' }}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      <CameraView
        ref={camera}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        facing="back"
        flash={flash}
        animateShutter
        onCameraReady={() => setReady(true)}
      />

      {size.w > 0 ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: guideW, height: guideH, backgroundColor: 'rgba(254,69,135,0.10)' }}>
            <Corner top left />
            <Corner top right />
            <Corner bottom left />
            <Corner bottom right />
          </View>
        </View>
      ) : null}

      <View pointerEvents="none" style={{ position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center' }}>
        <Text style={[caps(11), pillStyle(colors.yellow)]}>{ready ? 'Fit the whole page in the frame' : 'Starting camera…'}</Text>
      </View>

      <Pressable
        onPress={() => setFlash((f) => FLASH_ORDER[(FLASH_ORDER.indexOf(f) + 1) % FLASH_ORDER.length]!)}
        accessibilityRole="button"
        accessibilityLabel={`${FLASH_LABEL[flash]}. Tap to change`}
        style={{ position: 'absolute', top: 52, right: 14, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.ink, backgroundColor: flash === 'off' ? colors.white : colors.yellow }}
      >
        <Icon name="flash" size={16} />
        <Text style={caps(11)}>{FLASH_LABEL[flash]}</Text>
      </Pressable>

      {hint ? (
        <View pointerEvents="none" style={{ position: 'absolute', bottom: 12, left: 0, right: 0, alignItems: 'center' }}>
          <Text style={[caps(11, colors.white), pillStyle(colors.pink)]}>{hint}</Text>
        </View>
      ) : null}
    </View>
  );
});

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
