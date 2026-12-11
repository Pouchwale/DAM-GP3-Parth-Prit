/** Loading, empty and error states. An unreachable server is normal on the office LAN. */
import { ApiError } from '@dam/shared';
import { ActivityIndicator, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, text } from '../theme';
import { Button } from './Button';
import { Card } from './Card';
import { Icon, type IconName } from './Icon';
import { Heading } from './Text';

export function LoadingState({ label = 'Loading…', style }: { label?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ padding: 24, alignItems: 'center', gap: 10 }, style]} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.pink} size="large" />
      <Text style={text.note}>{label}</Text>
    </View>
  );
}

export function EmptyState({
  title,
  message,
  icon = 'file',
  action,
}: {
  title: string;
  message?: string;
  icon?: IconName;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <Card shadow={colors.yellow} style={{ alignItems: 'flex-start' }}>
      <Icon name={icon} size={28} />
      <Heading size={20}>{title}</Heading>
      {message ? <Text style={text.note}>{message}</Text> : null}
      {action ? <Button title={action.label} onPress={action.onPress} variant="yellow" size="md" /> : null}
    </Card>
  );
}

export function ErrorState({
  error,
  onRetry,
  retrying,
  title,
}: {
  error: unknown;
  onRetry?: () => void;
  retrying?: boolean;
  title?: string;
}) {
  const network = error instanceof ApiError && error.isNetwork;
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  return (
    <Card shadow={colors.pink} style={{ alignItems: 'flex-start' }}>
      <Icon name={network ? 'wifiOff' : 'alert'} size={28} />
      <Heading size={20}>{title ?? (network ? 'Cannot reach the server' : 'Could not load this')}</Heading>
      <Text style={text.note}>
        {network ? 'Check you are on the office WiFi and the server PC is on. Files you add still wait on the phone.' : message}
      </Text>
      {onRetry ? <Button title="Retry" icon="refresh" onPress={onRetry} loading={retrying} variant="yellow" size="md" /> : null}
    </Card>
  );
}

/** A thin banner inside a screen (offline note, queue warning). */
export function Banner({
  title,
  message,
  tone = 'blue',
  icon,
}: {
  title: string;
  message?: string;
  tone?: 'blue' | 'pink' | 'yellow';
  icon?: IconName;
}) {
  const shadow = tone === 'blue' ? colors.blue : tone === 'pink' ? colors.pink : colors.yellow;
  const titleColour = tone === 'blue' ? colors.blueShade : tone === 'pink' ? colors.pinkShade : colors.ink;
  return (
    <Card shadow={shadow} gap={4}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {icon ? <Icon name={icon} size={16} color={titleColour} /> : null}
        <Text style={[text.small, { fontFamily: 'Mulish_800ExtraBold', fontSize: 11, letterSpacing: 0.44, textTransform: 'uppercase', color: titleColour }]}>
          {title}
        </Text>
      </View>
      {message ? <Text style={[text.note, { color: colors.ink }]}>{message}</Text> : null}
    </Card>
  );
}
