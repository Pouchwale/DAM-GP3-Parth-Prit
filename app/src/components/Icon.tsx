/** Line icons drawn like the mockups (lucide shapes, 2.4 stroke). Bundled, nothing loaded at runtime. */
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from '../theme';

type Shape = { d: string } | { circle: [number, number, number] } | { rect: [number, number, number, number, number] };

const ICONS = {
  back: [{ d: 'm15 18-6-6 6-6' }],
  next: [{ d: 'm9 18 6-6-6-6' }],
  down: [{ d: 'm6 9 6 6 6-6' }],
  up: [{ d: 'm18 15-6-6-6 6' }],
  camera: [
    { d: 'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z' },
    { circle: [12, 13, 3] },
  ],
  upload: [{ d: 'M12 16V4' }, { d: 'm6 10 6-6 6 6' }, { d: 'M4 20h16' }],
  home: [{ d: 'm3 11 9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' }],
  review: [{ d: 'M9 11l3 3L22 4' }, { d: 'M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11' }],
  search: [{ circle: [11, 11, 7] }, { d: 'm21 21-4.3-4.3' }],
  close: [{ d: 'M18 6 6 18' }, { d: 'm6 6 12 12' }],
  check: [{ d: 'M20 6 9 17l-5-5' }],
  share: [{ d: 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8' }, { d: 'm16 6-4-4-4 4' }, { d: 'M12 2v13' }],
  flash: [{ d: 'M13 2 3 14h9l-1 8 10-12h-9l1-8z' }],
  settings: [
    {
      d: 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z',
    },
    { circle: [12, 12, 3] },
  ],
  refresh: [{ d: 'M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8' }, { d: 'M21 3v5h-5' }],
  qr: [
    { d: 'M3 7V5a2 2 0 0 1 2-2h2' },
    { d: 'M17 3h2a2 2 0 0 1 2 2v2' },
    { d: 'M21 17v2a2 2 0 0 1-2 2h-2' },
    { d: 'M7 21H5a2 2 0 0 1-2-2v-2' },
    { d: 'M7 12h10' },
  ],
  trash: [
    { d: 'M3 6h18' },
    { d: 'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6' },
    { d: 'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2' },
  ],
  file: [{ d: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z' }, { d: 'M14 2v4a2 2 0 0 0 2 2h4' }],
  image: [
    { rect: [3, 3, 18, 18, 2] },
    { circle: [9, 9, 2] },
    { d: 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21' },
  ],
  wifiOff: [
    { d: 'M12 20h.01' },
    { d: 'M8.5 16.429a5 5 0 0 1 7 0' },
    { d: 'M5 12.859a10 10 0 0 1 5.17-2.69' },
    { d: 'M19 12.859a10 10 0 0 0-2.007-1.523' },
    { d: 'M2 8.82a15 15 0 0 1 4.177-2.643' },
    { d: 'M22 8.82a15 15 0 0 0-11.288-3.764' },
    { d: 'm2 2 20 20' },
  ],
  alert: [
    { d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3' },
    { d: 'M12 9v4' },
    { d: 'M12 17h.01' },
  ],
  filter: [{ d: 'M3 6h18' }, { d: 'M7 12h10' }, { d: 'M10 18h4' }],
  cloud: [
    { d: 'M12 13v8' },
    { d: 'M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242' },
    { d: 'm8 17 4-4 4 4' },
  ],
  plus: [{ d: 'M5 12h14' }, { d: 'M12 5v14' }],
  minus: [{ d: 'M5 12h14' }],
  link: [
    { d: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' },
    { d: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' },
  ],
  edit: [
    {
      d: 'M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z',
    },
  ],
} satisfies Record<string, Shape[]>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22, color = colors.ink }: { name: IconName; size?: number; color?: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {(ICONS[name] as Shape[]).map((s, i) => {
        if ('d' in s) return <Path key={i} d={s.d} />;
        if ('circle' in s) return <Circle key={i} cx={s.circle[0]} cy={s.circle[1]} r={s.circle[2]} />;
        return <Rect key={i} x={s.rect[0]} y={s.rect[1]} width={s.rect[2]} height={s.rect[3]} rx={s.rect[4]} />;
      })}
    </Svg>
  );
}
