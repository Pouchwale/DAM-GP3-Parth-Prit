/**
 * All pages of one document in a list: hold the grip and drag a page up or down to change the order,
 * or remove it. Rows have a fixed height so a drag distance maps straight to a new position.
 */
import { Image } from 'expo-image';
import { useState } from 'react';
import { Text, View } from 'react-native';
import type { IncomingFile } from '../lib/queue';
import { caps, colors, radius, text } from '../theme';
import { IconButton } from './Button';

const ROW = 112;
const GAP = 10;
const STEP = ROW + GAP;

interface Props {
  pages: IncomingFile[];
  onChange: (pages: IncomingFile[]) => void;
  /** Called while dragging so the parent can stop its ScrollView from scrolling. */
  onDragging?: (dragging: boolean) => void;
}

export function PageSorter({ pages, onChange, onDragging }: Props) {
  const [drag, setDrag] = useState<{ from: number; startY: number; dy: number } | null>(null);

  const count = pages.length;
  const targetFor = (from: number, dy: number) => Math.min(count - 1, Math.max(0, from + Math.round(dy / STEP)));
  const target = drag ? targetFor(drag.from, drag.dy) : -1;

  function endDrag(commit: boolean) {
    if (drag && commit) {
      const to = targetFor(drag.from, drag.dy);
      if (to !== drag.from) {
        const next = [...pages];
        const [moved] = next.splice(drag.from, 1);
        next.splice(to, 0, moved!);
        onChange(next);
      }
    }
    setDrag(null);
    onDragging?.(false);
  }

  function remove(index: number) {
    onChange(pages.filter((_, i) => i !== index));
  }

  return (
    <View style={{ height: count * STEP - GAP }}>
      {pages.map((p, i) => {
        // Rows between the dragged one and its target slide one step to make room.
        let shift = 0;
        if (drag && i !== drag.from) {
          if (drag.from < target && i > drag.from && i <= target) shift = -STEP;
          if (drag.from > target && i < drag.from && i >= target) shift = STEP;
        }
        const dragging = drag?.from === i;
        const top = i * STEP + (dragging ? drag.dy : shift);
        const shownNumber = dragging ? target + 1 : i + 1 + Math.sign(shift);
        return (
          <View
            key={p.uri}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top,
              height: ROW,
              zIndex: dragging ? 10 : 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              padding: 8,
              borderRadius: radius.md,
              borderWidth: 2,
              borderColor: colors.ink,
              backgroundColor: dragging ? colors.yellow : colors.white,
              transform: dragging ? [{ scale: 1.03 }] : undefined,
            }}
          >
            <View
              onStartShouldSetResponder={() => true}
              onMoveShouldSetResponder={() => true}
              onResponderTerminationRequest={() => false}
              onResponderGrant={(e) => {
                onDragging?.(true);
                setDrag({ from: i, startY: e.nativeEvent.pageY, dy: 0 });
              }}
              onResponderMove={(e) => setDrag((d) => (d ? { ...d, dy: e.nativeEvent.pageY - d.startY } : d))}
              onResponderRelease={() => endDrag(true)}
              onResponderTerminate={() => endDrag(false)}
              accessibilityRole="adjustable" accessibilityLabel={`Drag page ${i + 1} to change the order`} style={{ width: 36, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' }}>
              <GripIcon />
            </View>
            <Image source={{ uri: p.uri }} style={{ width: 70, height: ROW - 18, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.yellowTint }} contentFit="cover" accessibilityLabel={`Page ${i + 1}`} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={caps(13)}>Page {shownNumber}</Text>
              <Text style={text.small}>Hold the grip and drag to move</Text>
            </View>
            <IconButton icon="close" label={`Remove page ${i + 1}`} size={40} onPress={() => remove(i)} />
          </View>
        );
      })}
    </View>
  );
}

/** Six dots: the usual "drag me" handle. */
function GripIcon() {
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {[0, 1].map((c) => (
        <View key={c} style={{ gap: 4 }}>
          {[0, 1, 2].map((r) => (
            <View key={r} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.ink }} />
          ))}
        </View>
      ))}
    </View>
  );
}

