/**
 * PouchWale brand tokens, copied from docs/design/pouchwale-tokens.json.
 * Web maps these into Tailwind (web/src/styles/index.css); the app uses them in app/src/theme.ts.
 * Contrast rule: body text is ink on white or yellow only; white on pink/blue/orange only at
 * 19px bold or 24px and larger.
 */
export const colors = {
  yellow: '#F3E33F',
  pink: '#FE4587',
  blue: '#149EDA',
  orange: '#FF561D',
  white: '#FFFFFF',
  ink: '#111111',
  yellowTint: '#FAF1A6',
  yellowShade: '#D9C92A',
  pinkTint: '#FFB5D1',
  pinkShade: '#D52A6C',
  blueTint: '#9CD9EE',
  blueShade: '#0E7BAB',
  orangeTint: '#FFB59A',
  orangeShade: '#DB3E0B',
  /** Secondary text on white: 9.1:1 */
  fg2: '#4A4A4A',
} as const;

export const radius = { sm: 6, md: 12, lg: 20, xl: 32, pill: 999 } as const;

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 48, 8: 64 } as const;

export const fontSize = {
  mega: 96,
  h1: 72,
  h2: 48,
  h3: 32,
  h4: 24,
  lead: 20,
  body: 16,
  small: 14,
  micro: 12,
} as const;

/** Hard offset shadows, never blurred: [x, y, colour]. */
export const shadow = {
  sm: [0, 2, colors.ink],
  md: [4, 4, colors.ink],
  lg: [8, 8, colors.ink],
  pop: [6, 6, colors.pink],
} as const;

export const borderWidth = { base: 2, strong: 3 } as const;

export const tracking = { display: -0.01, caps: 0.04 } as const;

export const lineHeight = { display: 0.92, tight: 1.15, body: 1.45 } as const;
