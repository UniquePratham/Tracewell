import React, { useState } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { useAuth } from "../lib/auth";
import { API_BASE } from "../lib/api";
import { hasPermission, roleLabel, type Permission } from "../lib/rbac";
import { useTheme } from "../theme/ThemeProvider";
import { Button, KeyValue, Panel, PanelHeader } from "../components/ui";
import { metrics, mono, sans } from "../theme/tokens";

/** What each role may do, in the operator's words, from the shared RBAC table. */
const CAPABILITIES: Array<{ permission: Permission; label: string }> = [
  { permission: "sample:collect", label: "Collect and seal samples" },
  { permission: "transfer:initiate", label: "Send custody transfers" },
  { permission: "transfer:pickup", label: "Pick up transfers as courier" },
  { permission: "transfer:receive", label: "Receive and accept handovers" },
  { permission: "sample:process_and_test", label: "Verify, process and test samples" },
  { permission: "evidence:upload", label: "Upload evidence and log readings" },
  { permission: "incident:resolve", label: "Resolve incidents" },
  { permission: "sethu:manage", label: "Manage Sethu assets" },
];

export default function SettingsScreen() {
  const { colors, mode, setMode } = useTheme();
  const { user, signOut } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={{ padding: metrics.space4, gap: metrics.space4, paddingBottom: metrics.space8 }}
    >
      <Panel>
        <PanelHeader title="Account" icon="person-circle-outline" />
        <View style={{ padding: metrics.space4, gap: metrics.space2 }}>
          <KeyValue label="Name" value={user?.name ?? "—"} />
          <KeyValue label="Email" value={user?.email ?? "—"} />
          <KeyValue label="Role" value={roleLabel(user?.role) || "—"} />
          <KeyValue label="Organisation" value={user ? `${user.organisationCode}` : "—"} />
          {user?.organisationName ? (
            <Text style={{ ...sans(), fontSize: 12, color: colors.muted, textAlign: "right" }}>{user.organisationName}</Text>
          ) : null}
        </View>
      </Panel>

      <Panel>
        <PanelHeader title="What your role can do" subtitle="Enforced by the server on every request" />
        <View style={{ padding: metrics.space4, gap: metrics.space2 }}>
          {CAPABILITIES.map((c) => {
            const ok = hasPermission(user?.role, c.permission);
            return (
              <View key={c.permission} style={{ flexDirection: "row", alignItems: "center", gap: metrics.space2 }}>
                <Ionicons
                  name={ok ? "checkmark-circle" : "remove-circle-outline"}
                  size={16}
                  color={ok ? colors.successBorder : colors.rule}
                />
                <Text style={{ ...mono(ok ? 500 : 400), fontSize: 12, color: ok ? colors.ink : colors.muted }}>{c.label}</Text>
              </View>
            );
          })}
        </View>
      </Panel>

      <Panel>
        <PanelHeader title="Appearance" subtitle="The same Laboratory theme as the web console" />
        <View style={{ flexDirection: "row", padding: metrics.space4, gap: metrics.space2 }}>
          {([
            { id: "platform", label: "Light mode", icon: "sunny-outline" },
            { id: "night", label: "Dark mode", icon: "moon-outline" },
          ] as const).map((opt) => {
            const selected = mode === opt.id;
            return (
              <Pressable
                key={opt.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => setMode(opt.id)}
                style={({ pressed }) => ({
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  minHeight: metrics.touch,
                  borderWidth: metrics.borderBar,
                  borderColor: selected ? colors.accent : colors.inkRule,
                  backgroundColor: selected ? colors.accent : pressed ? colors.paper2 : colors.paper3,
                })}
              >
                <Ionicons name={opt.icon} size={16} color={selected ? colors.accentInk : colors.ink2} />
                <Text style={{ ...mono(700), fontSize: 12, color: selected ? colors.accentInk : colors.ink }}>{opt.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Panel>

      <Panel>
        <PanelHeader title="Connection" />
        <View style={{ padding: metrics.space4, gap: metrics.space2 }}>
          <Text style={{ ...mono(400), fontSize: 11, color: colors.muted }}>Web console and API</Text>
          <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(API_BASE)}>
            <Text style={{ ...mono(500), fontSize: 12, color: colors.accent, textDecorationLine: "underline" }} selectable>
              {API_BASE}
            </Text>
          </Pressable>
          <Text style={{ ...sans(), fontSize: 12, color: colors.muted, lineHeight: 17 }}>
            Registering samples, splitting aliquots, Sethu credentials and administration are on the web console.
          </Text>
          <Text style={{ ...mono(400), fontSize: 11, color: colors.muted }}>
            App version {Constants.expoConfig?.version ?? "1.0.0"}
          </Text>
        </View>
      </Panel>

      <Button
        label={busy ? "Signing out…" : "Sign out"}
        variant="danger"
        icon="log-out-outline"
        loading={busy}
        onPress={async () => {
          setBusy(true);
          await signOut();
          router.replace("/login");
        }}
      />
    </ScrollView>
  );
}
