import { DOC_STATUS_LABEL, type DocStatus, type Flag } from '@dam/shared';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { caps, colors, radius } from '../theme';

export interface PillProps {
  label: string;
  background?: string;
  color?: string;
  onPress?: () => void;
  size?: 'sm' | 'md';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/** Small rounded tag: type pill, date chip, counts. Pressable chips get a 44 px touch area. */
export function Pill({ label, background = colors.white, color = colors.ink, onPress, size = 'md', style, accessibilityLabel }: PillProps) {
  const body = (
    <View
      style={[
        {
          backgroundColor: background,
          borderWidth: 2,
          borderColor: colors.ink,
          borderRadius: radius.pill,
          paddingHorizontal: size === 'sm' ? 9 : 10,
          paddingVertical: size === 'sm' ? 3 : 5,
          alignSelf: 'flex-start',
        },
        style,
      ]}
    >
      <Text numberOfLines={1} style={caps(11, color)}>
        {label}
      </Text>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel ?? label}
      hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }}
      style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
    >
      {body}
    </Pressable>
  );
}

const STATUS_LOOK: Record<DocStatus, { label: string; bg: string; fg: string }> = {
  queued: { label: DOC_STATUS_LABEL.queued, bg: colors.white, fg: colors.ink },
  processing: { label: 'Reading', bg: colors.blueTint, fg: colors.ink },
  needs_review: { label: 'Review', bg: colors.yellow, fg: colors.ink },
  complete: { label: 'Done', bg: colors.white, fg: colors.ink },
  failed: { label: DOC_STATUS_LABEL.failed, bg: colors.pink, fg: colors.white },
};

export function StatusBadge({ status }: { status: DocStatus }) {
  const look = STATUS_LOOK[status];
  return <Pill label={look.label} background={look.bg} color={look.fg} size="sm" accessibilityLabel={DOC_STATUS_LABEL[status]} />;
}

const FLAG_LOOK: Record<Flag, { label: string; bg: string; fg: string }> = {
  red: { label: 'Red', bg: colors.pink, fg: colors.white },
  yellow: { label: 'Yellow', bg: colors.yellow, fg: colors.ink },
  green: { label: 'Green', bg: colors.white, fg: colors.ink },
};

export function FlagBadge({ flag }: { flag: Flag }) {
  const look = FLAG_LOOK[flag];
  return <Pill label={look.label} background={look.bg} color={look.fg} size="sm" />;
}

/** Green / yellow / red counts as in the Review header. */
export function FlagCounts({ green, yellow, red }: { green: number; yellow: number; red: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel={`${green} green, ${yellow} yellow, ${red} red`}>
      <Pill label={String(green)} size="sm" />
      <Pill label={String(yellow)} size="sm" background={colors.yellow} />
      <Pill label={String(red)} size="sm" background={colors.pink} color={colors.white} />
    </View>
  );
}
