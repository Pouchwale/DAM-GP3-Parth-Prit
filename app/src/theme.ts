/**
 * App theme built from the shared PouchWale tokens (shared/src/tokens.ts).
 * Android ignores fontWeight for custom fonts, so every weight is its own family name.
 */
import { borderWidth, colors, fontSize, lineHeight, radius, space } from '@dam/shared';
import type { TextStyle } from 'react-native';

export { colors, radius, space, borderWidth, fontSize };

/** Font files loaded in the root layout; keys are the family names used below. */
export const fontFiles = {
  Mada_900Black: require('@expo-google-fonts/mada/900Black/Mada_900Black.ttf'),
  Mada_700Bold: require('@expo-google-fonts/mada/700Bold/Mada_700Bold.ttf'),
  Mulish_500Medium: require('@expo-google-fonts/mulish/500Medium/Mulish_500Medium.ttf'),
  Mulish_600SemiBold: require('@expo-google-fonts/mulish/600SemiBold/Mulish_600SemiBold.ttf'),
  Mulish_700Bold: require('@expo-google-fonts/mulish/700Bold/Mulish_700Bold.ttf'),
  Mulish_800ExtraBold: require('@expo-google-fonts/mulish/800ExtraBold/Mulish_800ExtraBold.ttf'),
} as const;

export const fonts = {
  display: 'Mada_900Black',
  displayBold: 'Mada_700Bold',
  body: 'Mulish_500Medium',
  bodySemi: 'Mulish_600SemiBold',
  bodyBold: 'Mulish_700Bold',
  bodyHeavy: 'Mulish_800ExtraBold',
} as const;

/** Mada headings: uppercase, line-height 0.92 of the size. */
export function display(size: number, color: string = colors.ink): TextStyle {
  return {
    fontFamily: fonts.display,
    fontSize: size,
    lineHeight: Math.round(size * lineHeight.display) + 2,
    textTransform: 'uppercase',
    color,
    // Mada sits high in its box on Android; a little top padding keeps caps from clipping.
    paddingTop: Math.round(size * 0.08),
  };
}

/** Small uppercase label used for eyebrows, legends, pills and buttons (Mulish 800, tracked). */
export function caps(size = 12, color: string = colors.ink): TextStyle {
  return {
    fontFamily: fonts.bodyHeavy,
    fontSize: size,
    letterSpacing: size * 0.04,
    textTransform: 'uppercase',
    color,
  };
}

export const text = {
  body: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink, lineHeight: 20 } as TextStyle,
  bodyStrong: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink, lineHeight: 20 } as TextStyle,
  small: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.fg2, lineHeight: 17 } as TextStyle,
  note: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.fg2, lineHeight: 19 } as TextStyle,
};

export const border = {
  borderWidth: borderWidth.base,
  borderColor: colors.ink,
} as const;

/** Flag colours for badges and card shadows. */
export const flagColor = { red: colors.pink, yellow: colors.yellow, green: colors.white } as const;
