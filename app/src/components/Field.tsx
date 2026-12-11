import { forwardRef, useState, type ReactNode } from 'react';
import { Pressable, Text, TextInput, View, type StyleProp, type TextInputInstance, type TextInputProps, type ViewStyle } from 'react-native';
import { caps, colors, fonts, radius, text } from '../theme';
import { ShadowBox } from './Card';

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string | null;
  hint?: string;
  /** Large 18 px value text, as on the Review cards. */
  big?: boolean;
  style?: StyleProp<ViewStyle>;
  right?: ReactNode;
}

export const TextField = forwardRef<TextInputInstance, TextFieldProps>(function TextField(
  { label, error, hint, big, style, right, onFocus, onBlur, ...input },
  ref,
) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ gap: 6 }, style]}>
      {label ? <Text style={caps(12, colors.fg2)}>{label}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <TextInput
          ref={ref}
          placeholderTextColor={colors.fg2}
          accessibilityLabel={input.accessibilityLabel ?? label}
          {...input}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 48,
            fontFamily: fonts.bodyBold,
            fontSize: big ? 18 : 16,
            letterSpacing: big ? 0.6 : 0,
            color: colors.ink,
            backgroundColor: colors.white,
            borderWidth: focused ? 3 : 2,
            borderColor: error ? colors.pinkShade : focused ? colors.pink : colors.ink,
            borderRadius: radius.md,
            paddingHorizontal: focused ? 13 : 14,
            paddingVertical: 10,
          }}
        />
        {right}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[text.note, { color: colors.pinkShade, fontFamily: fonts.bodyBold }]}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={text.small}>{hint}</Text>
      ) : null}
    </View>
  );
});

export interface Option<T extends string | number> {
  value: T;
  label: string;
}

/**
 * Single-choice group. 'grid' = two pill columns (document type), 'wrap' = pills that wrap
 * (department), 'list' = full-width rows (company).
 */
export function SelectPills<T extends string | number>({
  label,
  options,
  value,
  onChange,
  layout = 'wrap',
  allowClear,
}: {
  label?: string;
  options: Option<T>[];
  value: T | null | undefined;
  onChange: (value: T | null) => void;
  layout?: 'grid' | 'wrap' | 'list';
  allowClear?: boolean;
}) {
  return (
    <View style={{ gap: 10 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {label ? <Text style={caps(12, colors.fg2)}>{label}</Text> : null}
      <View
        style={
          layout === 'list'
            ? { gap: 10 }
            : { flexDirection: 'row', flexWrap: 'wrap', gap: layout === 'grid' ? 10 : 8 }
        }
      >
        {options.map((o) => {
          const selected = o.value === value;
          const onPress = () => onChange(selected && allowClear ? null : o.value);
          if (layout === 'list') {
            return (
              <ShadowBox
                key={String(o.value)}
                onPress={onPress}
                shadow={selected ? colors.ink : null}
                background={selected ? colors.yellow : colors.white}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={o.label}
                style={{ minHeight: 52, justifyContent: 'center', paddingHorizontal: 16 }}
              >
                <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink }}>{o.label}</Text>
              </ShadowBox>
            );
          }
          return (
            <ShadowBox
              key={String(o.value)}
              onPress={onPress}
              shadow={selected ? colors.ink : null}
              background={selected ? colors.pink : colors.white}
              radius={radius.pill}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={o.label}
              outerStyle={layout === 'grid' ? { width: '48%', flexGrow: 1 } : null}
              style={{ minHeight: layout === 'grid' ? 48 : 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: layout === 'grid' ? 12 : 14 }}
            >
              <Text numberOfLines={2} style={[caps(12, selected ? colors.white : colors.ink), { textAlign: 'center' }]}>
                {o.label}
              </Text>
            </ShadowBox>
          );
        })}
      </View>
    </View>
  );
}

/** The big search input with a hard shadow, as in the Home header. */
export function SearchBox({
  value,
  onChangeText,
  onSubmit,
  autoFocus,
  placeholder = 'GST, vendor, invoice no., vehicle…',
}: {
  value: string;
  onChangeText: (t: string) => void;
  onSubmit: () => void;
  autoFocus?: boolean;
  placeholder?: string;
}) {
  return (
    <ShadowBox radius={radius.md} style={{ flexDirection: 'row', alignItems: 'center' }}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        autoFocus={autoFocus}
        placeholder={placeholder}
        placeholderTextColor={colors.fg2}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="Search documents"
        style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink, paddingHorizontal: 16, paddingVertical: 12, minHeight: 50 }}
      />
      {value ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={caps(16)}>×</Text>
        </Pressable>
      ) : null}
    </ShadowBox>
  );
}
