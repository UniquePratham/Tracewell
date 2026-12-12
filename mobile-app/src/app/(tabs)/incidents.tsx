import React, { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { api, describeError } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { humanize } from "../../lib/rbac";
import { useLoad } from "../../lib/useLoad";
import { useTheme } from "../../theme/ThemeProvider";
import { Button, Chip, EmptyState, Field, LoadError, Loading, Notice, StatusBadge } from "../../components/ui";
import { metrics, mono, sans, type Tone } from "../../theme/tokens";

interface IncidentRow {
  id: string;
  errorType: string;
  severity: string;
  workflowStage: string | null;
  whatWentWrong: string;
  whyBlocked: string;
  howToResolve: string;
  resolutionStatus: string;
  resolutionNotes: string | null;
  detectedAt: string;
  sample?: { sampleCode: string } | null;
  organisation?: { code: string; name: string } | null;
  resolvedBy?: { name: string } | null;
}

const STATUSES = ["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"] as const;

/**
 * The web "Accidental error and incident centre": every blocked error says
 * what went wrong, why it was blocked and how to resolve it. Resolving needs
 * written notes, which are stored with the operator's name in the audit log.
 */
export default function IncidentsScreen() {
  const { colors } = useTheme();
  const { can } = useAuth();
  const router = useRouter();
  const { data, error, loading, refreshing, refresh, reload } = useLoad<{ incidents: IncidentRow[] }>("/api/incidents");
  const [filter, setFilter] = useState<string | null>("OPEN");
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null);

  const all = data?.incidents ?? [];
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of all) m.set(i.resolutionStatus, (m.get(i.resolutionStatus) ?? 0) + 1);
    return m;
  }, [all]);
  const rows = filter ? all.filter((i) => i.resolutionStatus === filter) : all;
  const canResolve = can("incident:resolve");

  async function resolveIncident(inc: IncidentRow, resolutionStatus: "RESOLVED" | "DISMISSED") {
    const resolutionNotes = notesById[inc.id]?.trim() ?? "";
    if (resolutionNotes.length < 4) {
      setMsg({ tone: "warning", text: "Write what you checked before resolving or dismissing (at least 4 characters)." });
      return;
    }
    setBusyId(inc.id);
    setMsg(null);
    try {
      await api(`/api/incidents/${inc.id}/resolve`, {
        method: "POST",
        body: {
          resolutionStatus,
          resolutionNotes,
          restoreSealIntact: resolutionStatus === "RESOLVED" && inc.errorType === "BROKEN_SEAL",
        },
      });
      setMsg({
        tone: "success",
        text:
          resolutionStatus === "RESOLVED"
            ? "Incident resolved and append-only resolution event recorded."
            : "Incident dismissed and append-only resolution event recorded.",
      });
      setNotesById((p) => ({ ...p, [inc.id]: "" }));
    } catch (err) {
      setMsg({ tone: "danger", text: describeError(err, "Failed to update incident").title });
    } finally {
      await reload();
      setBusyId(null);
    }
  }

  if (loading) return <Loading label="Loading incidents" />;

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={{ padding: metrics.space4, gap: metrics.space3, paddingBottom: metrics.space8 }}
      data={rows}
      keyExtractor={(item) => item.id}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.accent} colors={[colors.accent]} />
      }
      ListHeaderComponent={
        <View style={{ gap: metrics.space3 }}>
          <Text style={{ ...sans(), fontSize: 13, color: colors.muted, lineHeight: 18 }}>
            Every blocked error explains what went wrong, why it was blocked, and how an authorised officer resolves it.
          </Text>
          {error ? <LoadError message={error} onRetry={() => void refresh()} /> : null}
          {msg ? <Notice tone={msg.tone} title={msg.text} /> : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            <Chip label={`All (${all.length})`} selected={!filter} onPress={() => setFilter(null)} />
            {STATUSES.map((st) => (
              <Chip key={st} label={`${humanize(st)} (${counts.get(st) ?? 0})`} selected={filter === st} onPress={() => setFilter(st)} />
            ))}
          </ScrollView>
        </View>
      }
      ListEmptyComponent={
        <EmptyState
          icon="shield-checkmark-outline"
          title={filter ? `No ${humanize(filter).toLowerCase()} incidents.` : "No incidents recorded."}
          detail={filter === "OPEN" ? "Nothing is waiting for review." : undefined}
        />
      }
      renderItem={({ item: inc }) => (
        <View
          style={{
            borderWidth: metrics.borderBar,
            borderColor: inc.resolutionStatus === "OPEN" ? colors.dangerBorder : colors.inkRule,
            backgroundColor: colors.paper3,
            padding: metrics.space4,
            gap: metrics.space2,
          }}
        >
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
            <StatusBadge label={inc.errorType} tone="danger" />
            <StatusBadge label={inc.severity} />
            <StatusBadge label={inc.resolutionStatus} />
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: metrics.space3 }}>
            {inc.sample ? (
              <Pressable accessibilityRole="link" onPress={() => router.push(`/sample/${encodeURIComponent(inc.sample!.sampleCode)}`)} hitSlop={6}>
                <Text style={{ ...mono(700), fontSize: 12, color: colors.accent, textDecorationLine: "underline" }}>{inc.sample.sampleCode}</Text>
              </Pressable>
            ) : null}
            <Text style={{ ...mono(400), fontSize: 11, color: colors.muted }}>{inc.organisation?.code ?? "Unassigned"}</Text>
            <Text style={{ ...mono(400), fontSize: 11, color: colors.muted }}>Stage: {inc.workflowStage ?? "N/A"}</Text>
            <Text style={{ ...mono(400), fontSize: 11, color: colors.muted }}>{new Date(inc.detectedAt).toLocaleString()}</Text>
          </View>

          <Text style={{ ...mono(700), fontSize: 13, color: colors.ink, lineHeight: 19 }}>{inc.whatWentWrong}</Text>
          <Text style={{ ...sans(), fontSize: 13, color: colors.ink2, lineHeight: 19 }}>
            <Text style={sans(600)}>Why blocked: </Text>
            {inc.whyBlocked}
          </Text>
          <Text style={{ ...sans(), fontSize: 13, color: colors.muted, lineHeight: 19 }}>
            <Text style={{ ...sans(600), color: colors.ink2 }}>Corrective action: </Text>
            {inc.howToResolve}
          </Text>

          {inc.resolutionStatus === "OPEN" ? (
            canResolve ? (
              <View style={{ gap: metrics.space2, borderTopWidth: 1, borderTopColor: colors.rule, paddingTop: metrics.space3, marginTop: 4 }}>
                <Field
                  label="Resolution notes (required)"
                  value={notesById[inc.id] ?? ""}
                  onChangeText={(v) => setNotesById((p) => ({ ...p, [inc.id]: v }))}
                  placeholder="What did you check? (required, audit logged)"
                  autoCapitalize="sentences"
                  multiline
                  hint="Notes are required and are stored with your name in the audit log."
                />
                <View style={{ flexDirection: "row", gap: metrics.space2 }}>
                  <Button
                    style={{ flex: 1 }}
                    label="Resolve incident"
                    loading={busyId === inc.id}
                    disabled={(notesById[inc.id]?.trim().length ?? 0) < 4 || (busyId !== null && busyId !== inc.id)}
                    onPress={() => void resolveIncident(inc, "RESOLVED")}
                  />
                  <Button
                    style={{ flex: 1 }}
                    label="Dismiss"
                    variant="secondary"
                    disabled={(notesById[inc.id]?.trim().length ?? 0) < 4 || busyId !== null}
                    onPress={() => void resolveIncident(inc, "DISMISSED")}
                  />
                </View>
              </View>
            ) : (
              <Text style={{ ...sans(), fontSize: 12, color: colors.muted }}>
                An officer with incident resolution rights reviews this incident.
              </Text>
            )
          ) : inc.resolutionNotes ? (
            <View style={{ borderWidth: 1, borderColor: colors.rule, backgroundColor: colors.paper2, padding: metrics.space2 }}>
              <Text style={{ ...sans(), fontSize: 12, color: colors.ink2, lineHeight: 17 }}>
                Resolved by {inc.resolvedBy?.name ?? "System"}: {inc.resolutionNotes}
              </Text>
            </View>
          ) : null}
        </View>
      )}
    />
  );
}
