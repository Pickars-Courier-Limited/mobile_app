import { GlassBackButton } from "@/components/ui/GlassBackButton";
/**
 * Small themed building blocks shared by Settings, Wallet, account-change and
 * admin screens. Colours come only from theme tokens, so light and dark both
 * follow the Pickars palette (dark = obsidian page, charcoal cards).
 */
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { FadeInUp } from "@/theme/animations";
import { AppText } from "@/components/texts/AppText";

export const ngn = (n: number | null | undefined) =>
  `₦${Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;

export function ScreenHeader({
  title,
  onBack,
  right,
}: {
  title: string;
  onBack?: () => void;
  right?: React.ReactNode;
}) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View style={[k.header, { paddingTop: insets.top + 8 }]}>
      <GlassBackButton onPress={onBack ?? (() => router.back())} size={44} />
      <AppText
        size={18}
        weight="semibold"
        color={theme.text}
        style={k.headerTitle}
        numberOfLines={1}
      >
        {title}
      </AppText>
      <View style={k.headerRight}>{right}</View>
    </View>
  );
}

export function Group({
  title,
  children,
  style,
  index = 0,
}: {
  title?: string;
  children: React.ReactNode;
  style?: ViewStyle;
  index?: number;
}) {
  const { theme } = useTheme();
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <FadeInUp index={index} style={[{ marginBottom: 18 }, style]}>
      {!!title && (
        <AppText
          size={12}
          weight="semibold"
          color={theme.muted}
          style={k.groupTitle}
        >
          {title}
        </AppText>
      )}
      <View
        style={[
          k.group,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        {items.map((c, i) => (
          <View
            key={i}
            style={
              i > 0
                ? {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: theme.border,
                  }
                : undefined
            }
          >
            {c}
          </View>
        ))}
      </View>
    </FadeInUp>
  );
}

export function Row({
  icon,
  label,
  value,
  description,
  onPress,
  right,
  danger,
  disabled,
}: {
  icon?: React.ReactNode;
  label: string;
  value?: string;
  description?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress || disabled}
      style={({ pressed }) => [
        k.row,
        pressed && onPress ? { backgroundColor: theme.surfaceAlt } : null,
        disabled && { opacity: 0.45 },
      ]}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={label}
    >
      {!!icon && <View style={k.rowIcon}>{icon}</View>}
      <View style={{ flex: 1, gap: 2 }}>
        <AppText
          size={15}
          weight="medium"
          color={danger ? theme.primary : theme.text}
        >
          {label}
        </AppText>
        {!!description && (
          <AppText size={12} color={theme.muted}>
            {description}
          </AppText>
        )}
      </View>
      {!!value && (
        <AppText
          size={13}
          color={theme.muted}
          numberOfLines={1}
          style={{ maxWidth: "45%", marginRight: 6 }}
        >
          {value}
        </AppText>
      )}
      {right ??
        (onPress ? <ChevronRight size={18} color={theme.muted} /> : null)}
    </Pressable>
  );
}

export function Toggle({
  value,
  onValueChange,
  disabled,
}: {
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      trackColor={{ false: theme.switchTrackOff, true: theme.primary }}
      thumbColor="#FFFFFF"
      ios_backgroundColor={theme.switchTrackOff}
    />
  );
}

type SegmentIcon = React.ReactNode | ((active: boolean) => React.ReactNode);

function renderSegmentIcon(
  icon: SegmentIcon | undefined,
  active: boolean,
  activeFg: string,
  inactiveFg: string,
) {
  if (!icon) return null;
  if (typeof icon === "function") return icon(active);
  if (React.isValidElement(icon)) {
    return React.cloneElement(icon as React.ReactElement<{ color?: string }>, {
      color: active ? activeFg : inactiveFg,
    });
  }
  return icon;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { key: T; label: string; icon?: SegmentIcon }[];
  value: T;
  onChange: (v: T) => void;
  style?: ViewStyle;
}) {
  const { theme, isDark } = useTheme();
  const trackBg = theme.surfaceAlt ?? theme.background;
  const activeBg = isDark ? "#FFFFFF" : "#000000";
  const activeFg = isDark ? "#000000" : "#FFFFFF";
  const inactiveFg = theme.muted;

  return (
    <View
      style={[
        k.seg,
        {
          backgroundColor: trackBg,
          borderColor: theme.border,
        },
        style,
      ]}
    >
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            style={({ pressed }) => [
              k.segItem,
              on && {
                backgroundColor: activeBg,
                borderColor: activeBg,
                borderWidth: StyleSheet.hairlineWidth,
              },
              !on && pressed && { opacity: 0.75 },
            ]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
          >
            {renderSegmentIcon(o.icon, on, activeFg, inactiveFg)}
            <AppText
              size={13}
              weight={on ? "semibold" : "medium"}
              color={on ? activeFg : inactiveFg}
              style={{ color: on ? activeFg : inactiveFg }}
              numberOfLines={1}
            >
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
/**
 * Horizontally scrollable tab strip (pills). For tab sets that don't fit one
 * row on small phones: labels never wrap or clip, each tab is ≥ 44 pt tall,
 * and the selected tab is scrolled into view.
 */
export function ScrollTabs<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { key: T; label: string; icon?: SegmentIcon }[];
  value: T;
  onChange: (v: T) => void;
  style?: ViewStyle;
}) {
  const { theme, isDark } = useTheme();
  const scrollRef = React.useRef<any>(null);
  const layouts = React.useRef<Record<string, { x: number; width: number }>>({});
  const [viewport, setViewport] = React.useState(0);
  const activeBg = isDark ? "#FFFFFF" : "#000000";
  const activeFg = isDark ? "#000000" : "#FFFFFF";
  const inactiveFg = theme.muted;
  const trackBg = theme.surfaceAlt ?? theme.background;

  const reveal = React.useCallback(
    (key: string, animated = true) => {
      const l = layouts.current[key];
      if (!l || !viewport) return;
      scrollRef.current?.scrollTo({ x: Math.max(0, l.x - (viewport - l.width) / 2), animated });
    },
    [viewport],
  );

  React.useEffect(() => {
    reveal(value);
  }, [value, reveal]);

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={(e) => setViewport(e.nativeEvent.layout.width)}
      contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8, gap: 8 }}
      style={[{ flexGrow: 0 }, style]}
      accessibilityRole="tablist"
    >
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            onLayout={(e) => {
              layouts.current[o.key] = { x: e.nativeEvent.layout.x, width: e.nativeEvent.layout.width };
              if (on) reveal(o.key, false);
            }}
            hitSlop={{ top: 4, bottom: 4 }}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 7,
              minHeight: 44,
              paddingHorizontal: 16,
              borderRadius: 999,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: on ? activeBg : theme.border,
              backgroundColor: on ? activeBg : trackBg,
              opacity: !on && pressed ? 0.75 : 1,
            })}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
          >
            {renderSegmentIcon(o.icon, on, activeFg, inactiveFg)}
            <AppText size={13.5} weight={on ? "semibold" : "medium"} color={on ? activeFg : inactiveFg} style={{ color: on ? activeFg : inactiveFg }} numberOfLines={1}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function PillButton({
  title,
  onPress,
  variant = "primary",
  loading,
  disabled,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "inverse" | "ghost" | "danger";
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle;
}) {
  const { theme } = useTheme();
  const bg =
    variant === "primary"
      ? theme.primary
      : variant === "inverse" || variant === "danger"
        ? theme.neutral
        : "transparent";
  const fg =
    variant === "primary"
      ? theme.onPrimary
      : variant === "danger"
        ? theme.primary
        : variant === "inverse"
          ? theme.onNeutral
          : theme.text;
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        k.pill,
        { backgroundColor: bg, opacity: off ? 0.5 : pressed ? 0.85 : 1 },
        (variant === "ghost" ||
          variant === "inverse" ||
          variant === "danger") && {
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.border,
        },
        style,
      ]}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon}
      {!loading && (
        <AppText size={15} weight="semibold" color={fg}>
          {title}
        </AppText>
      )}
    </Pressable>
  );
}

export const Field = React.forwardRef<
  any,
  TextInputProps & { label?: string; error?: string | null; prefix?: string }
>(function Field({ label, error, prefix, style, ...rest }, ref) {
  const { theme, isDark } = useTheme();
  return (
    <View style={{ marginBottom: 14 }}>
      {!!label && (
        <AppText
          size={12}
          weight="medium"
          color={theme.muted}
          style={{ marginBottom: 6, marginLeft: 4 }}
        >
          {label}
        </AppText>
      )}
      <View
        style={[
          k.field,
          {
            backgroundColor: theme.background,
            borderColor: error ? theme.primary : theme.inputBorder,
          },
        ]}
      >
        {!!prefix && (
          <AppText size={15} color={theme.muted} style={{ marginRight: 8 }}>
            {prefix}
          </AppText>
        )}
        <TextInput
          ref={ref}
          placeholderTextColor={theme.inputPlaceholder}
          keyboardAppearance={isDark ? "dark" : "light"}
          style={[
            k.fieldInput,
            { color: theme.text, fontFamily: "Lufga-Regular" },
            { letterSpacing: 0 },
            style,
          ]}
          {...rest}
        />
      </View>
      {!!error && (
        <AppText
          size={12}
          color={theme.primary}
          style={{ marginTop: 6, marginLeft: 4 }}
        >
          {error}
        </AppText>
      )}
    </View>
  );
});

export function Card({
  children,
  style,
  index,
  isDark,
}: {
  children: React.ReactNode;
  style?: ViewStyle | ViewStyle[];
  index?: number;
  isDark?: boolean;
}) {
  const { theme, isDark: ctxDark } = useTheme();
  const dark = isDark ?? ctxDark;
  return (
    <FadeInUp
      index={index ?? 0}
      style={[
        k.card,
        {
          backgroundColor: dark ? theme.surface : theme.background,
          borderColor: theme.border,
          borderWidth: StyleSheet.hairlineWidth,
        },
        style as any,
      ]}
    >
      {children}
    </FadeInUp>
  );
}

export function Chip({
  label,
  on,
  onPress,
}: {
  label: string;
  on?: boolean;
  onPress?: () => void;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        k.chip,
        {
          backgroundColor: on
            ? theme.primary
            : (theme.surfaceAlt ?? theme.surface),
          borderColor: on ? theme.primary : theme.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <AppText
        size={13}
        weight={on ? "semibold" : "medium"}
        color={on ? theme.onPrimary : theme.text}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const k = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  headerTitle: { flex: 1, textAlign: "center", marginHorizontal: 8 },
  headerRight: { minWidth: 44, alignItems: "flex-end" },
  groupTitle: { marginLeft: 6, marginBottom: 8, letterSpacing: 0.4 },
  group: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    minHeight: 58,
    paddingVertical: 12,
  },
  rowIcon: { width: 26, marginRight: 12, alignItems: "center" },
  seg: {
    flexDirection: "row",
    borderRadius: 15,
    padding: 3,
    marginHorizontal: 0,
    marginVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  segItem: {
    flex: 1,
    minHeight: 40,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  pill: {
    height: 54,
    borderRadius: 999,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  field: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    minHeight: 54,
  },
  fieldInput: { flex: 1, fontSize: 15, paddingVertical: 14 },
  card: {
    borderRadius: 20,
    padding: 16,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
});
