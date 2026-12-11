/** Screen frame pieces: coloured header band, yellow bottom action bar, bottom navigation. */
import { router, usePathname, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCan } from '../lib/query';
import { caps, colors, display, radius } from '../theme';
import { IconButton } from './Button';
import { Icon, type IconName } from './Icon';

export type HeaderColour = 'pink' | 'blue' | 'orange';

export interface ScreenHeaderProps {
  colour: HeaderColour;
  title: string;
  eyebrow?: string;
  /** Back button; true uses router.back with a fallback to Home. */
  back?: boolean | (() => void);
  right?: ReactNode;
  /** Content under the title (search box, filters). */
  children?: ReactNode;
  titleSize?: number;
  /** Row shown above the title instead of the back/eyebrow row (Home: logo and user). */
  top?: ReactNode;
}

export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export function ScreenHeader({ colour, title, eyebrow, back, right, children, titleSize = 32, top }: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  const onBack = typeof back === 'function' ? back : goBack;
  return (
    <View
      style={{
        backgroundColor: colors[colour],
        borderBottomWidth: 3,
        borderColor: colors.ink,
        paddingTop: insets.top + 14,
        paddingHorizontal: 20,
        paddingBottom: 18,
        gap: 10,
      }}
    >
      {top ?? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
          {back ? <IconButton icon="back" label="Back" onPress={onBack} /> : null}
          {eyebrow ? (
            <Text numberOfLines={1} style={[caps(12, colors.yellow), { flexShrink: 1 }]}>
              {eyebrow}
            </Text>
          ) : null}
          {right ? <View style={{ marginLeft: 'auto', flexDirection: 'row', gap: 8, alignItems: 'center' }}>{right}</View> : null}
        </View>
      )}
      <Text accessibilityRole="header" numberOfLines={3} style={display(titleSize, colors.white)}>
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Yellow action bar at the bottom of a form screen. */
export function BottomBar({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        {
          backgroundColor: colors.yellow,
          borderTopWidth: 3,
          borderColor: colors.ink,
          paddingTop: 12,
          paddingHorizontal: 20,
          paddingBottom: 12 + Math.max(insets.bottom, 8),
          gap: 10,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

type NavKey = 'home' | 'scan' | 'review' | 'search';

const NAV: { key: NavKey; label: string; icon: IconName; href: Href; match: (p: string) => boolean }[] = [
  { key: 'home', label: 'Home', icon: 'home', href: '/', match: (p) => p === '/' },
  { key: 'scan', label: 'Scan', icon: 'camera', href: '/scan-setup', match: (p) => p.startsWith('/scan') || p === '/upload' },
  { key: 'review', label: 'Review', icon: 'review', href: '/review', match: (p) => p.startsWith('/review') },
  { key: 'search', label: 'Search', icon: 'search', href: '/search', match: (p) => p.startsWith('/search') || p.startsWith('/document') },
];

/** Home / Scan / Review / Search. Scan and Review are hidden for roles that cannot use them. */
export function BottomNav() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const canUpload = useCan('upload');
  const canReview = useCan('review');
  const items = NAV.filter((n) => (n.key === 'scan' ? canUpload : n.key === 'review' ? canReview : true));
  return (
    <View
      accessibilityRole="tablist"
      style={{
        backgroundColor: colors.yellow,
        borderTopWidth: 3,
        borderColor: colors.ink,
        paddingTop: 10,
        paddingHorizontal: 12,
        paddingBottom: 10 + Math.max(insets.bottom, 8),
        flexDirection: 'row',
        gap: 4,
      }}
    >
      {items.map((n) => {
        const active = n.match(pathname);
        return (
          <Pressable
            key={n.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={n.label}
            onPress={() => {
              if (pathname === n.href) return;
              if (n.key === 'home') router.dismissTo('/');
              else router.navigate(n.href);
            }}
            style={({ pressed }) => ({
              flex: 1,
              alignItems: 'center',
              gap: 4,
              paddingVertical: 6,
              borderRadius: radius.md,
              borderWidth: 2,
              borderColor: active ? colors.ink : 'transparent',
              backgroundColor: active ? colors.white : 'transparent',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Icon name={n.icon} size={22} />
            <Text style={caps(11)}>{n.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** White screen body; children usually a ScrollView or FlatList. */
export function Screen({ children, background = colors.white }: { children: ReactNode; background?: string }) {
  return <View style={{ flex: 1, backgroundColor: background }}>{children}</View>;
}
