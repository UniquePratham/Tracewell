import React from "react";
import { Redirect, Tabs, useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../lib/auth";
import { hasAny } from "../../lib/rbac";
import { useTheme } from "../../theme/ThemeProvider";
import { Loading } from "../../components/ui";
import { metrics, mono } from "../../theme/tokens";

/**
 * Signed-in area. Tabs follow the web sidebar, filtered by the same
 * permissions: a role never sees a tab the API would refuse. Settings sits in
 * the header, as it sits beside Sign out on the web.
 */
export default function TabsLayout() {
  const { user, ready } = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.paper }}>
        <Loading label="Checking session" />
      </View>
    );
  }

  if (!user) return <Redirect href="/login" />;

  const canTransfer = hasAny(user.role, ["transfer:initiate", "transfer:receive", "transfer:pickup"]);
  const tabBarHeight = 58 + insets.bottom;

  const icon =
    (outline: keyof typeof Ionicons.glyphMap, filled: keyof typeof Ionicons.glyphMap) =>
    ({ color, focused }: { color: unknown; focused: boolean }) => (
      <Ionicons name={focused ? filled : outline} size={22} color={String(color ?? "")} />
    );

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.paper3 },
        headerTintColor: colors.ink,
        headerTitleStyle: { ...mono(700), fontSize: 15 },
        headerShadowVisible: false,
        headerRight: () => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings"
            onPress={() => router.push("/settings")}
            hitSlop={6}
            style={({ pressed }) => ({
              width: metrics.touch,
              height: metrics.touch,
              marginRight: metrics.space2,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: pressed ? colors.paper2 : "transparent",
            })}
          >
            <Ionicons name="settings-outline" size={20} color={colors.ink2} />
          </Pressable>
        ),
        tabBarStyle: {
          backgroundColor: colors.railBg,
          borderTopWidth: metrics.borderBar,
          borderTopColor: colors.railBorder,
          height: tabBarHeight,
          paddingTop: 6,
          paddingBottom: insets.bottom + 4,
        },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.railMuted,
        tabBarLabelStyle: { ...mono(500), fontSize: 10, marginTop: 2 },
        sceneStyle: { backgroundColor: colors.paper },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Dashboard", tabBarIcon: icon("grid-outline", "grid") }}
      />
      <Tabs.Screen
        name="samples"
        options={{
          title: "Sample Registry",
          tabBarLabel: "Samples",
          tabBarIcon: icon("flask-outline", "flask"),
        }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          title: "Scan QR",
          tabBarLabel: "Scan",
          headerShown: false,
          tabBarIcon: icon("qr-code-outline", "qr-code"),
        }}
      />
      <Tabs.Screen
        name="transfers"
        options={{
          title: "Transfers",
          href: canTransfer ? undefined : null,
          tabBarIcon: icon("swap-horizontal-outline", "swap-horizontal"),
        }}
      />
      <Tabs.Screen
        name="incidents"
        options={{
          title: "Incident Centre",
          tabBarLabel: "Incidents",
          tabBarIcon: icon("warning-outline", "warning"),
        }}
      />
    </Tabs>
  );
}
