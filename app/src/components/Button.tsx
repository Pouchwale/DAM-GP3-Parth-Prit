import { ActivityIndicator, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { caps, colors, radius } from '../theme';
import { ShadowBox } from './Card';
import { Icon, type IconName } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'yellow' | 'blue' | 'ghost';

const LOOK: Record<Exclude<ButtonVariant, 'ghost'>, { bg: string; fg: string; shadow: string | null }> = {
  primary: { bg: colors.pink, fg: colors.white, shadow: colors.ink },
  secondary: { bg: colors.white, fg: colors.ink, shadow: null },
  yellow: { bg: colors.yellow, fg: colors.ink, shadow: colors.ink },
  blue: { bg: colors.blue, fg: colors.white, shadow: colors.ink },
};

export interface ButtonProps {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  /** 48 px (default) or 44 px tall. */
  size?: 'lg' | 'md';
  /** Stretch to fill the row. */
  grow?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/** Pill button with an uppercase label; primary is pink with a hard ink shadow. */
export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  loading,
  size = 'lg',
  grow,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const minHeight = size === 'lg' ? 48 : 44;
  if (variant === 'ghost') {
    return (
      <Pressable
        onPress={onPress}
        disabled={disabled || loading}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        hitSlop={8}
        style={({ pressed }) => [
          { minHeight: 44, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed || disabled ? 0.6 : 1 },
          style,
        ]}
      >
        {icon ? <Icon name={icon} size={16} color={colors.pinkShade} /> : null}
        <Text style={caps(11, colors.pinkShade)}>{title}</Text>
      </Pressable>
    );
  }
  const look = LOOK[variant];
  return (
    <ShadowBox
      onPress={onPress}
      disabled={disabled || loading}
      shadow={look.shadow}
      background={look.bg}
      radius={radius.pill}
      accessibilityLabel={accessibilityLabel ?? title}
      outerStyle={[grow ? { flexGrow: 1, flexBasis: 0 } : null, style]}
      style={{ minHeight, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}
    >
      {loading ? (
        <ActivityIndicator color={look.fg} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
          {icon ? <Icon name={icon} size={20} color={look.fg} /> : null}
          <Text numberOfLines={2} style={[caps(size === 'lg' ? 13 : 12, look.fg), { textAlign: 'center', flexShrink: 1 }]}>
            {title}
          </Text>
        </View>
      )}
    </ShadowBox>
  );
}

/** 44 px round icon button (back, share, remove). */
export function IconButton({
  icon,
  onPress,
  label,
  background = colors.white,
  color = colors.ink,
  disabled,
  size = 44,
}: {
  icon: IconName;
  onPress?: () => void;
  label: string;
  background?: string;
  color?: string;
  disabled?: boolean;
  size?: number;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: radius.pill,
        borderWidth: 2,
        borderColor: colors.ink,
        backgroundColor: background,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
        flexShrink: 0,
      })}
    >
      <Icon name={icon} size={Math.round(size * 0.48)} color={color} />
    </Pressable>
  );
}
