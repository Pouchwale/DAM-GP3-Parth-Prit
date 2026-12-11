/**
 * Adjust corners (AppCrop): the photo with the found page outlined and four yellow handles to drag
 * onto the page corners. Corners are fractions of the image, top-left first, clockwise.
 */
import { Image } from 'expo-image';
import { useState } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import type { Point, Quad } from '../lib/pageDetect';
import { caps, colors, radius } from '../theme';

const HANDLE = 44;

interface Props {
  uri: string;
  width: number;
  height: number;
  corners: Quad;
  onChange: (corners: Quad) => void;
  found: boolean;
}

export function CornerAdjust({ uri, width, height, corners, onChange, found }: Props) {
  const [box, setBox] = useState({ w: 0, h: 0 });

  // Where the photo sits inside the box with contentFit="contain".
  const scale = box.w && box.h ? Math.min(box.w / width, box.h / height) : 0;
  const shownW = width * scale;
  const shownH = height * scale;
  const offX = (box.w - shownW) / 2;
  const offY = (box.h - shownH) / 2;

  const toScreen = (p: Point) => ({ x: offX + p.x * shownW, y: offY + p.y * shownH });
  const pts = corners.map(toScreen);

  // Which handle is held: where the finger and that corner were when the drag began.
  const [held, setHeld] = useState<{ index: number; pageX: number; pageY: number; corner: Point } | null>(null);

  function moveHeld(pageX: number, pageY: number) {
    if (!held || !shownW || !shownH) return;
    const next = [...corners] as Quad;
    next[held.index] = {
      x: Math.min(1, Math.max(0, held.corner.x + (pageX - held.pageX) / shownW)),
      y: Math.min(1, Math.max(0, held.corner.y + (pageY - held.pageY) / shownH)),
    };
    onChange(next);
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.fg2 }} onLayout={(e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {scale > 0 ? (
        <>
          <Image source={{ uri }} style={{ position: 'absolute', left: offX, top: offY, width: shownW, height: shownH }} contentFit="fill" accessibilityLabel="Photo of the page" />
          <Svg width={box.w} height={box.h} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
            <Polygon
              points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
              fill={colors.pink}
              fillOpacity={0.16}
              stroke={colors.yellow}
              strokeWidth={3}
              strokeLinejoin="round"
            />
          </Svg>
          {pts.map((p, i) => (
            <View
              key={i}
              onStartShouldSetResponder={() => true}
              onMoveShouldSetResponder={() => true}
              onResponderTerminationRequest={() => false}
              onResponderGrant={(e) => setHeld({ index: i, pageX: e.nativeEvent.pageX, pageY: e.nativeEvent.pageY, corner: corners[i]! })}
              onResponderMove={(e) => moveHeld(e.nativeEvent.pageX, e.nativeEvent.pageY)}
              onResponderRelease={() => setHeld(null)}
              onResponderTerminate={() => setHeld(null)}
              accessibilityRole="adjustable"
              accessibilityLabel={['Top left corner', 'Top right corner', 'Bottom right corner', 'Bottom left corner'][i]}
              style={{ position: 'absolute', left: p.x - HANDLE / 2, top: p.y - HANDLE / 2, width: HANDLE, height: HANDLE, alignItems: 'center', justifyContent: 'center' }}
            >
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: held?.index === i ? colors.pink : colors.yellow, borderWidth: 2, borderColor: colors.ink }} />
            </View>
          ))}
        </>
      ) : null}
      <View pointerEvents="none" style={{ position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center' }}>
        <Text
          style={[
            caps(11, found ? colors.ink : colors.white),
            { backgroundColor: found ? colors.yellow : colors.pink, borderWidth: 2, borderColor: colors.ink, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 14, overflow: 'hidden' },
          ]}
        >
          {found ? 'Page found · drag a corner to fix it' : 'Drag the corners onto the page'}
        </Text>
      </View>
    </View>
  );
}
