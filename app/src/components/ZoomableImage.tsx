/**
 * Pinch, pan and double-tap zoom for a document page (react-native-gesture-handler v3 hooks +
 * reanimated). One-finger pan only moves the image while zoomed, so the screen still scrolls.
 */
import { useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import {
  GestureDetector,
  useExclusiveGestures,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { AuthedImage } from './AuthedImage';

const MAX_SCALE = 6;

interface Props {
  path: string | null;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/** Keyed by path, so a new page always starts unzoomed. */
export function ZoomableImage(props: Props) {
  return <Zoomable key={props.path ?? ''} {...props} />;
}

function Zoomable({ path, style, accessibilityLabel }: Props) {
  const [zoomed, setZoomed] = useState(false);
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedTx = useSharedValue(0);
  const savedTy = useSharedValue(0);

  const pinch = usePinchGesture({
    onUpdate: (e) => {
      'worklet';
      scale.value = Math.min(MAX_SCALE, Math.max(1, savedScale.value * e.scale));
    },
    onDeactivate: () => {
      'worklet';
      if (scale.value < 1.05) {
        scale.value = withTiming(1);
        tx.value = withTiming(0);
        ty.value = withTiming(0);
        savedTx.value = 0;
        savedTy.value = 0;
        savedScale.value = 1;
        scheduleOnRN(setZoomed, false);
      } else {
        savedScale.value = scale.value;
        scheduleOnRN(setZoomed, true);
      }
    },
  });

  const pan = usePanGesture({
    enabled: zoomed,
    onUpdate: (e) => {
      'worklet';
      tx.value = savedTx.value + e.translationX;
      ty.value = savedTy.value + e.translationY;
    },
    onDeactivate: () => {
      'worklet';
      savedTx.value = tx.value;
      savedTy.value = ty.value;
    },
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onActivate: () => {
      'worklet';
      const next = scale.value > 1 ? 1 : 2.5;
      scale.value = withTiming(next);
      savedScale.value = next;
      tx.value = withTiming(0);
      ty.value = withTiming(0);
      savedTx.value = 0;
      savedTy.value = 0;
      scheduleOnRN(setZoomed, next > 1);
    },
  });

  const gesture = useExclusiveGestures(doubleTap, useSimultaneousGestures(pinch, pan));

  const animated = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));

  return (
    <View style={[{ overflow: 'hidden' }, style]} accessibilityLabel={accessibilityLabel} accessibilityHint="Pinch or double-tap to zoom">
      <GestureDetector gesture={gesture}>
        <Animated.View style={[{ flex: 1 }, animated]}>
          <AuthedImage path={path} contentFit="contain" bordered={false} style={{ flex: 1 }} fallbackLabel="Image not available" />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
