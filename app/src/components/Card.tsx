/**
 * Hard offset shadow, never blurred. Android elevation shadows are soft, so the shadow is a solid
 * view of the same shape drawn behind the card and shifted down-right.
 */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { borderWidth, colors, radius as radii } from '../theme';

export interface ShadowBoxProps {
  children?: ReactNode;
  /** Shadow colour; null for no shadow. */
  shadow?: string | null;
  offset?: number;
  radius?: number;
  background?: string;
  border?: number;
  /** Style of the visible face (padding, layout). */
  style?: StyleProp<ViewStyle>;
  /** Style of the outer box (margins, flex, width). */
  outerStyle?: StyleProp<ViewStyle>;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'link' | 'none';
  accessibilityState?: { selected?: boolean; disabled?: boolean; checked?: boolean };
  dashed?: boolean;
}

export function ShadowBox({
  children,
  shadow = colors.ink,
  offset = 4,
  radius = radii.md,
  background = colors.white,
  border = borderWidth.base,
  style,
  outerStyle,
  onPress,
  onLongPress,
  disabled,
  accessibilityLabel,
  accessibilityRole,
  accessibilityState,
  dashed,
}: ShadowBoxProps) {
  const pad = shadow ? offset : 0;
  const face = (pressed: boolean): StyleProp<ViewStyle> => [
    {
      backgroundColor: background,
      borderRadius: radius,
      borderWidth: border,
      borderColor: colors.ink,
      borderStyle: dashed ? 'dashed' : 'solid',
    },
    // Always set, never removed: dropping `transform` between renders crashes the new renderer.
    { transform: [{ translateX: pressed && pad ? pad / 2 : 0 }, { translateY: pressed && pad ? pad / 2 : 0 }] },
    disabled ? { opacity: 0.55 } : null,
    style,
  ];
  const shadowLayer = shadow ? (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { top: pad, left: pad, backgroundColor: shadow, borderRadius: radius }]}
    />
  ) : null;

  if (!onPress && !onLongPress) {
    return (
      <View style={[{ paddingRight: pad, paddingBottom: pad }, outerStyle]}>
        {shadowLayer}
        <View style={face(false)}>{children}</View>
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      accessibilityRole={accessibilityRole ?? 'button'}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled, ...accessibilityState }}
      style={[{ paddingRight: pad, paddingBottom: pad }, outerStyle]}
    >
      {({ pressed }) => (
        <>
          {shadowLayer}
          <View style={face(pressed && !disabled)}>{children}</View>
        </>
      )}
    </Pressable>
  );
}

/** A content card: white, ink border, 12 px radius, hard shadow in the given colour. */
export function Card({ padding = 14, gap = 10, style, ...rest }: ShadowBoxProps & { padding?: number; gap?: number }) {
  return <ShadowBox {...rest} style={[{ padding, gap }, style]} />;
}
