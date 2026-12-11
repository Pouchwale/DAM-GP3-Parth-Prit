/** Server images (thumbnails, pages, crops) need the bearer token, so expo-image sends it as a header. */
import { Image, type ImageContentFit, type ImageLoadEventData } from 'expo-image';
import { useState } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { authHeaders, serverUrlFor } from '../lib/session';
import { colors, radius, text } from '../theme';
import { Icon } from './Icon';

export function AuthedImage({
  path,
  style,
  contentFit = 'cover',
  fallbackLabel,
  accessibilityLabel,
  onLoad,
  bordered = true,
}: {
  /** API path ("/api/v1/documents/5/image?page=2") or absolute URL; null shows the placeholder. */
  path: string | null | undefined;
  style?: StyleProp<ViewStyle>;
  contentFit?: ImageContentFit;
  fallbackLabel?: string;
  accessibilityLabel?: string;
  onLoad?: (e: ImageLoadEventData) => void;
  bordered?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const frame: StyleProp<ViewStyle> = [
    {
      backgroundColor: colors.yellowTint,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    },
    bordered ? { borderWidth: 2, borderColor: colors.ink, borderRadius: radius.sm } : null,
    style,
  ];
  if (!path || failed === path) {
    return (
      <View style={frame} accessibilityLabel={accessibilityLabel}>
        {fallbackLabel ? (
          <Text style={[text.small, { color: colors.ink, textAlign: 'center', padding: 6 }]}>{fallbackLabel}</Text>
        ) : (
          <Icon name="image" size={18} color={colors.fg2} />
        )}
      </View>
    );
  }
  return (
    <View style={frame}>
      <Image
        source={{ uri: serverUrlFor(path), headers: authHeaders(), cacheKey: path }}
        style={{ width: '100%', height: '100%' }}
        contentFit={contentFit}
        cachePolicy="disk"
        transition={120}
        accessibilityLabel={accessibilityLabel}
        onError={() => setFailed(path)}
        onLoad={onLoad}
      />
    </View>
  );
}
