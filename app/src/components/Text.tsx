import type { ReactNode } from 'react';
import { Text, type StyleProp, type TextProps, type TextStyle } from 'react-native';
import { caps, colors, display, text } from '../theme';

interface Props extends TextProps {
  children?: ReactNode;
  color?: string;
  style?: StyleProp<TextStyle>;
}

/** Mada 900 uppercase heading. */
export function Heading({ size = 24, color = colors.ink, style, ...rest }: Props & { size?: number }) {
  return <Text accessibilityRole="header" {...rest} style={[display(size, color), style]} />;
}

/** Small uppercase tracked label (eyebrows, legends, pills). */
export function Caps({ size = 12, color = colors.ink, style, ...rest }: Props & { size?: number }) {
  return <Text {...rest} style={[caps(size, color), style]} />;
}

export function Body({ strong, color, style, ...rest }: Props & { strong?: boolean }) {
  return <Text {...rest} style={[strong ? text.bodyStrong : text.body, color ? { color } : null, style]} />;
}

export function Small({ color, style, ...rest }: Props) {
  return <Text {...rest} style={[text.small, color ? { color } : null, style]} />;
}

export function Note({ style, ...rest }: Props) {
  return <Text {...rest} style={[text.note, style]} />;
}
