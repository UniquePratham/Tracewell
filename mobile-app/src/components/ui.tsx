import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../theme/ThemeProvider";
import { metrics, mono, sans, toneColors, toneForStatus, type Tone } from "../theme/tokens";

export type IconName = keyof typeof Ionicons.glyphMap;

/** Square panel with a 2px ink border, as on the web (`Panel`). */
export function Panel({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        {
          borderWidth: metrics.borderBar,
          borderColor: colors.inkRule,
          backgroundColor: colors.paper3,
          borderRadius: metrics.radiusCard,
          overflow: "hidden",
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Panel title bar: paper-2 band with a 2px rule underneath (`PanelHeader`). */
export function PanelHeader({
  title,
  subtitle,
  right,
  icon,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  icon?: IconName;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: metrics.space2,
        borderBottomWidth: metrics.borderBar,
        borderBottomColor: colors.inkRule,
        backgroundColor: colors.paper2,
        paddingHorizontal: metrics.space4,
        paddingVertical: metrics.space3,
      }}
    >
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", gap: metrics.space2 }}>
        {icon ? (
          <Ionicons name={icon} size={16} color={colors.accent} style={{ marginTop: 1 }} />
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            accessibilityRole="header"
            style={{ ...mono(700), fontSize: 14, color: colors.ink, letterSpacing: -0.2 }}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text style={{ ...sans(), fontSize: 12, color: colors.muted, marginTop: 2, lineHeight: 16 }}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      {right}
    </View>
  );
}

const TONE_ICON: Record<Tone, IconName | null> = {
  success: "checkmark-circle-outline",
  warning: "time-outline",
  danger: "alert-circle-outline",
  info: "information-circle-outline",
  neutral: null,
};

/** Square status chip with a tone icon (`StatusBadge` on the web). */
export function StatusBadge({
  label,
  tone,
  icon,
  showIcon = true,
}: {
  label: string;
  /** Defaults to the web's `toneForStatus(label)`. */
  tone?: Tone;
  icon?: IconName;
  showIcon?: boolean;
}) {
  const { colors } = useTheme();
  const resolved = tone ?? toneForStatus(label);
  const c = toneColors(colors, resolved);
  const glyph = icon ?? (showIcon ? TONE_ICON[resolved] : null);
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: 4,
        borderWidth: metrics.borderHair,
        borderColor: c.border,
        backgroundColor: c.bg,
        paddingHorizontal: 7,
        paddingVertical: 2,
      }}
    >
      {glyph ? <Ionicons name={glyph} size={11} color={c.fg} /> : null}
      <Text style={{ ...mono(500), fontSize: 11, color: c.fg }}>{label}</Text>
    </View>
  );
}

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  loading = false,
  icon,
  style,
  compact = false,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const palette = {
    primary: { bg: colors.accent, pressed: colors.accentHover, border: colors.accent, fg: colors.accentInk },
    secondary: { bg: colors.paper3, pressed: colors.paper2, border: colors.inkRule, fg: colors.ink },
    danger: { bg: colors.dangerBg, pressed: colors.dangerBg, border: colors.dangerBorder, fg: colors.dangerFg },
    ghost: { bg: "transparent", pressed: colors.paper2, border: "transparent", fg: colors.ink2 },
  }[variant];

  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          minHeight: compact ? 36 : metrics.touch,
          paddingHorizontal: compact ? metrics.space3 : metrics.space4,
          borderWidth: metrics.borderBar,
          borderColor: palette.border,
          backgroundColor: pressed ? palette.pressed : palette.bg,
          borderRadius: metrics.radiusControl,
          opacity: inactive ? 0.45 : 1,
          transform: [{ translateY: pressed ? 1 : 0 }],
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.fg} />
      ) : icon ? (
        <Ionicons name={icon} size={15} color={palette.fg} />
      ) : null}
      <Text style={{ ...mono(700), fontSize: 12, color: palette.fg }}>{label}</Text>
    </Pressable>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  keyboardType,
  autoCapitalize,
  error,
  hint,
  textContentType,
  returnKeyType,
  onSubmitEditing,
  multiline,
  right,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: "default" | "email-address" | "numeric" | "decimal-pad" | "numbers-and-punctuation";
  autoCapitalize?: "none" | "sentences" | "characters";
  error?: string | null;
  hint?: string;
  textContentType?: "username" | "password" | "none";
  returnKeyType?: "next" | "go" | "done";
  onSubmitEditing?: () => void;
  multiline?: boolean;
  /** An extra control inside the input row, such as a scan button. */
  right?: React.ReactNode;
}) {
  const { colors } = useTheme();
  // A password field gets a reveal toggle with an accessible name.
  const [revealed, setRevealed] = useState(false);
  const [focused, setFocused] = useState(false);
  const isPassword = Boolean(secureTextEntry);
  const hidden = isPassword && !revealed;

  return (
    <View style={{ gap: 4 }}>
      <Text style={{ ...mono(500), fontSize: 11, color: colors.ink2 }}>{label}</Text>
      <View
        style={{
          flexDirection: "row",
          alignItems: multiline ? "flex-start" : "center",
          borderWidth: metrics.borderBar,
          borderColor: error ? colors.dangerBorder : focused ? colors.focus : colors.inkRule,
          backgroundColor: colors.paper3,
          borderRadius: metrics.radiusControl,
          overflow: "hidden",
        }}
      >
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          secureTextEntry={hidden}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize ?? "none"}
          autoCorrect={false}
          textContentType={textContentType}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          multiline={multiline}
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: multiline ? 80 : metrics.touch,
            paddingHorizontal: metrics.space3,
            paddingVertical: metrics.space2,
            textAlignVertical: multiline ? "top" : "center",
            ...mono(400),
            fontSize: 13,
            color: colors.ink,
          }}
        />
        {right}
        {isPassword ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? "Hide password" : "Show password"}
            onPress={() => setRevealed((r) => !r)}
            hitSlop={8}
            style={({ pressed }) => ({
              width: metrics.touch,
              height: metrics.touch,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Ionicons
              name={revealed ? "eye-off-outline" : "eye-outline"}
              size={18}
              color={colors.muted}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={{ ...sans(), fontSize: 12, color: colors.dangerFg }}>{error}</Text>
      ) : hint ? (
        <Text style={{ ...sans(), fontSize: 12, color: colors.muted, lineHeight: 16 }}>{hint}</Text>
      ) : null}
    </View>
  );
}

/**
 * Result box used after an action: the web's green or red feedback banner,
 * with the Error Prevention Engine's "why blocked" and "resolution" lines.
 */
export function Notice({
  tone,
  title,
  whyBlocked,
  resolution,
  children,
}: {
  tone: Tone;
  title: string;
  whyBlocked?: string;
  resolution?: string;
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const c = toneColors(colors, tone);
  const icon = TONE_ICON[tone] ?? "information-circle-outline";
  return (
    <View
      accessibilityRole={tone === "danger" ? "alert" : undefined}
      accessibilityLiveRegion="polite"
      style={{
        borderWidth: metrics.borderBar,
        borderColor: c.border,
        backgroundColor: c.bg,
        padding: metrics.space3,
        gap: 4,
      }}
    >
      <View style={{ flexDirection: "row", gap: 6 }}>
        <Ionicons name={icon} size={15} color={c.fg} style={{ marginTop: 1 }} />
        <Text style={{ ...mono(700), fontSize: 12, color: c.fg, flex: 1, lineHeight: 17 }}>
          {title}
        </Text>
      </View>
      {whyBlocked ? (
        <Text style={{ ...sans(), fontSize: 12, color: c.fg, lineHeight: 17 }}>
          Why blocked: {whyBlocked}
        </Text>
      ) : null}
      {resolution ? (
        <Text style={{ ...sans(), fontSize: 12, color: c.fg, lineHeight: 17 }}>
          Resolution: {resolution}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/** Label on the left, value on the right, as in the web's state panels. */
export function KeyValue({
  label,
  value,
  valueStyle,
  right,
}: {
  label: string;
  value?: string;
  valueStyle?: StyleProp<TextStyle>;
  right?: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: metrics.space3,
        minHeight: 24,
      }}
    >
      <Text style={{ ...mono(400), fontSize: 12, color: colors.muted }}>{label}</Text>
      {right ?? (
        <Text
          style={[
            { ...mono(700), fontSize: 12, color: colors.ink, flexShrink: 1, textAlign: "right" },
            valueStyle,
          ]}
          numberOfLines={1}
          selectable
        >
          {value}
        </Text>
      )}
    </View>
  );
}

/** Underlined tab row, the mobile form of the web `Tabs` component. */
export function Tabs<T extends string>({
  value,
  onChange,
  tabs,
  label,
}: {
  value: T;
  onChange: (id: T) => void;
  tabs: Array<{ id: T; label: string; icon?: IconName; count?: number }>;
  label: string;
}) {
  const { colors } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      accessibilityLabel={label}
      contentContainerStyle={{ flexGrow: 1 }}
      style={{
        flexGrow: 0,
        borderBottomWidth: metrics.borderBar,
        borderBottomColor: colors.inkRule,
      }}
    >
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <Pressable
            key={t.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(t.id)}
            style={({ pressed }) => ({
              flexGrow: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              minHeight: metrics.touch,
              paddingHorizontal: metrics.space3,
              backgroundColor: active ? colors.paper3 : pressed ? colors.paper2 : "transparent",
              borderBottomWidth: 3,
              borderBottomColor: active ? colors.accent : "transparent",
              marginBottom: -2,
            })}
          >
            {t.icon ? (
              <Ionicons name={t.icon} size={14} color={active ? colors.accent : colors.muted} />
            ) : null}
            <Text style={{ ...mono(active ? 700 : 500), fontSize: 12, color: active ? colors.ink : colors.muted }}>
              {t.label}
            </Text>
            {t.count !== undefined ? (
              <View
                style={{
                  minWidth: 18,
                  paddingHorizontal: 4,
                  backgroundColor: active ? colors.accent : colors.paper2,
                  alignItems: "center",
                }}
              >
                <Text style={{ ...mono(700), fontSize: 10, color: active ? colors.accentInk : colors.muted }}>
                  {t.count}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Small selectable chip for filters and pickers. */
export function Chip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        minHeight: 34,
        paddingHorizontal: metrics.space3,
        borderWidth: metrics.borderBar,
        borderColor: selected ? colors.accent : colors.rule,
        backgroundColor: selected ? colors.accent : pressed ? colors.paper2 : colors.paper3,
      })}
    >
      {icon ? <Ionicons name={icon} size={13} color={selected ? colors.accentInk : colors.muted} /> : null}
      <Text style={{ ...mono(selected ? 700 : 500), fontSize: 11, color: selected ? colors.accentInk : colors.ink2 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Horizontal bar list, the web's `BarList` chart, with its numbers shown. */
export function BarList({
  data,
  onPressItem,
}: {
  data: Array<{ key: string; label: string; value: number }>;
  onPressItem?: (key: string) => void;
}) {
  const { colors } = useTheme();
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View style={{ gap: metrics.space2 }}>
      {data.map((d) => {
        const body = (
          <View style={{ gap: 3 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ ...mono(400), fontSize: 11, color: colors.ink2, flexShrink: 1 }} numberOfLines={1}>
                {d.label}
              </Text>
              <Text style={{ ...mono(700), fontSize: 11, color: colors.ink }}>{d.value}</Text>
            </View>
            <View style={{ height: 8, backgroundColor: colors.paper2 }}>
              <View
                style={{
                  height: 8,
                  width: `${(d.value / max) * 100}%`,
                  minWidth: d.value > 0 ? 3 : 0,
                  backgroundColor: colors.accent,
                }}
              />
            </View>
          </View>
        );
        return onPressItem ? (
          <Pressable
            key={d.key}
            accessibilityRole="button"
            accessibilityLabel={`${d.label}: ${d.value}`}
            onPress={() => onPressItem(d.key)}
          >
            {body}
          </Pressable>
        ) : (
          <View key={d.key} accessible accessibilityLabel={`${d.label}: ${d.value}`}>
            {body}
          </View>
        );
      })}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  detail,
}: {
  icon: IconName;
  title: string;
  detail?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        alignItems: "center",
        justifyContent: "center",
        gap: metrics.space2,
        paddingVertical: metrics.space8,
        paddingHorizontal: metrics.space4,
      }}
    >
      <Ionicons name={icon} size={28} color={colors.muted} />
      <Text style={{ ...mono(700), fontSize: 13, color: colors.ink2, textAlign: "center" }}>
        {title}
      </Text>
      {detail ? (
        <Text style={{ ...sans(), fontSize: 13, color: colors.muted, textAlign: "center", lineHeight: 18 }}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={{
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: metrics.space2,
        paddingVertical: metrics.space8,
        backgroundColor: colors.paper,
      }}
    >
      <ActivityIndicator color={colors.accent} />
      <Text style={{ ...mono(400), fontSize: 12, color: colors.muted }}>{label}</Text>
    </View>
  );
}

export function Divider() {
  const { colors } = useTheme();
  return <View style={{ height: metrics.borderHair, backgroundColor: colors.rule }} />;
}

/** Small caption above a value, as the web's 11px muted labels. */
export function Caption({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <Text style={{ ...mono(400), fontSize: 11, color: colors.muted }}>{children}</Text>;
}

/** A tappable row with a chevron, used for lists of records. */
export function RowLink({
  onPress,
  children,
  accessibilityLabel,
}: {
  onPress: () => void;
  children: React.ReactNode;
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: metrics.space2,
        paddingHorizontal: metrics.space4,
        paddingVertical: metrics.space3,
        backgroundColor: pressed ? colors.paper2 : "transparent",
      })}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>{children}</View>
      <Ionicons name="chevron-forward" size={15} color={colors.muted} />
    </Pressable>
  );
}

/** Banner for a screen's load error, with a retry. */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Notice tone="warning" title={message}>
      <View style={{ marginTop: 4, alignSelf: "flex-start" }}>
        <Button label="Try again" variant="secondary" compact icon="refresh-outline" onPress={onRetry} />
      </View>
    </Notice>
  );
}
