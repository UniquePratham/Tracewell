import React from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../lib/auth";
import { hasAny, humanize, LIFECYCLE_STAGES, roleLabel } from "../../lib/rbac";
import { useLoad } from "../../lib/useLoad";
import { useTheme } from "../../theme/ThemeProvider";
import {
  BarList,
  Divider,
  EmptyState,
  LoadError,
  Loading,
  Panel,
  PanelHeader,
  RowLink,
  StatusBadge,
} from "../../components/ui";
import { metrics, mono, sans } from "../../theme/tokens";

interface DashboardData {
  metrics: {
    totalSamples: number;
    pendingTransfers: number;
    openIncidents: number;
    verifiedCredentials: number;
    outboxPending: number;
  };
  stageBreakdown: Array<{ stage: string; count: number }>;
  activity: { days: string[]; events: number[]; registrations: number[] };
  incidentsByRule: Array<{ key: string; count: number }>;
  transfersByStatus: Array<{ key: string; count: number }>;
  recentIncidents: Array<{
    id: string;
    errorType: string;
    severity: string;
    whatWentWrong: string;
    resolutionStatus: string;
    sample?: { sampleCode: string } | null;
  }>;
  recentSamples: Array<{
    id: string;
    sampleCode: string;
    category: string;
    currentStage: string;
    verificationStatus: string;
    currentOrg?: { code: string } | null;
    sampleType?: { name: string } | null;
  }>;
}

/** The web's "Organisation operations dashboard", scoped to the signed-in role. */
export default function DashboardScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const { data, error, loading, refreshing, refresh } = useLoad<DashboardData>("/api/dashboard");

  if (loading) return <Loading label="Loading dashboard" />;

  const m = data?.metrics;
  const stageCounts = new Map((data?.stageBreakdown ?? []).map((s) => [s.stage, s.count]));
  const stages = LIFECYCLE_STAGES.map((s) => ({ key: s, label: humanize(s), value: stageCounts.get(s) ?? 0 }));
  const rules = (data?.incidentsByRule ?? [])
    .map((r) => ({ key: r.key, label: humanize(r.key), value: r.count }))
    .sort((a, b) => b.value - a.value);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={{ padding: metrics.space4, gap: metrics.space4, paddingBottom: metrics.space8 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.accent} colors={[colors.accent]} />
      }
    >
      <View style={{ gap: 4 }}>
        <Text style={{ ...mono(500), fontSize: 11, color: colors.muted }}>
          {user?.organisationCode} · {roleLabel(user?.role)}
        </Text>
        <Text style={{ ...mono(800), fontSize: 22, color: colors.ink, letterSpacing: -0.5 }} numberOfLines={2}>
          {user?.name}
        </Text>
        <Text style={{ ...sans(), fontSize: 13, color: colors.muted, lineHeight: 18 }}>
          Live figures for the samples, handovers and incidents your organisation may see.
        </Text>
      </View>

      {error ? <LoadError message={error} onRetry={() => void refresh()} /> : null}

      {m ? (
        <>
          {/* Plate figure: the one number that needs action. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${m.openIncidents} open error incidents. Open the Incident Centre`}
            onPress={() => router.push("/incidents")}
            style={({ pressed }) => ({
              borderWidth: metrics.borderBar,
              borderColor: m.openIncidents > 0 ? colors.dangerBorder : colors.inkRule,
              backgroundColor: pressed ? colors.paper2 : colors.plateBg,
              padding: metrics.space4,
              gap: metrics.space2,
            })}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ ...mono(500), fontSize: 12, color: colors.ink2 }}>Open error incidents</Text>
              <StatusBadge
                label={m.openIncidents > 0 ? "NEEDS REVIEW" : "CLEAR"}
                tone={m.openIncidents > 0 ? "danger" : "success"}
              />
            </View>
            <Text style={{ ...mono(800), fontSize: 48, color: colors.plateFigure, lineHeight: 54 }}>
              {m.openIncidents}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ ...sans(), fontSize: 12, color: colors.muted }}>
                Blocked mistakes awaiting resolution
              </Text>
              <Ionicons name="arrow-forward" size={16} color={colors.accent} />
            </View>
          </Pressable>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: metrics.space3 }}>
            {[
              { label: "Registered samples", value: m.totalSamples, icon: "flask-outline" as const, to: "/samples" as const },
              { label: "Pending handovers", value: m.pendingTransfers, icon: "swap-horizontal-outline" as const, to: hasAny(user?.role, ["transfer:initiate", "transfer:receive", "transfer:pickup"]) ? ("/transfers" as const) : null },
              { label: "Active Sethu VCs", value: m.verifiedCredentials, icon: "key-outline" as const, to: null },
              { label: "Outbox queue", value: m.outboxPending, icon: "layers-outline" as const, to: null },
            ].map((cell) => (
              <Pressable
                key={cell.label}
                disabled={!cell.to}
                accessibilityRole={cell.to ? "button" : undefined}
                accessibilityLabel={`${cell.label}: ${cell.value}`}
                onPress={() => cell.to && router.push(cell.to)}
                style={({ pressed }) => ({
                  flexBasis: "46%",
                  flexGrow: 1,
                  borderWidth: metrics.borderBar,
                  borderColor: colors.inkRule,
                  backgroundColor: pressed ? colors.paper2 : colors.paper3,
                  padding: metrics.space3,
                  gap: 6,
                })}
              >
                <Ionicons name={cell.icon} size={16} color={colors.accent} />
                <Text style={{ ...mono(800), fontSize: 26, color: colors.ink }}>{cell.value}</Text>
                <Text style={{ ...mono(400), fontSize: 11, color: colors.muted }}>{cell.label}</Text>
              </Pressable>
            ))}
          </View>

          <Panel>
            <PanelHeader
              title="Custody activity, last 14 days"
              subtitle="Custody events recorded and samples registered per day (UTC)"
            />
            <ActivityBars activity={data!.activity} />
          </Panel>

          <Panel>
            <PanelHeader title="Samples by lifecycle stage" subtitle="Current stage of every sample you can see" />
            <View style={{ padding: metrics.space4 }}>
              {m.totalSamples === 0 ? (
                <Text style={{ ...sans(), fontSize: 13, color: colors.muted }}>No samples registered yet.</Text>
              ) : (
                <BarList data={stages} onPressItem={() => router.push("/samples")} />
              )}
            </View>
          </Panel>

          <Panel>
            <PanelHeader
              title="Recent Digital Evidence Twins"
              subtitle="Latest specimens across authorised organisations"
            />
            {data!.recentSamples.length === 0 ? (
              <EmptyState icon="flask-outline" title="No samples yet" />
            ) : (
              data!.recentSamples.map((s, i) => (
                <View key={s.id}>
                  {i > 0 ? <Divider /> : null}
                  <RowLink
                    accessibilityLabel={`Open ${s.sampleCode}`}
                    onPress={() => router.push(`/sample/${encodeURIComponent(s.sampleCode)}`)}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <Text style={{ ...mono(700), fontSize: 13, color: colors.accent, flexShrink: 1 }} numberOfLines={1}>
                        {s.sampleCode}
                      </Text>
                      <StatusBadge label={s.currentStage} />
                    </View>
                    <Text style={{ ...mono(400), fontSize: 11, color: colors.muted }} numberOfLines={1}>
                      {s.sampleType?.name ?? s.category} · {s.currentOrg?.code ?? "Unassigned"}
                    </Text>
                  </RowLink>
                </View>
              ))
            )}
          </Panel>

          <Panel>
            <PanelHeader title="Error prevention activity" subtitle="Latest blocked operational mistakes" />
            {data!.recentIncidents.length === 0 ? (
              <EmptyState icon="shield-checkmark-outline" title="No incidents recorded" />
            ) : (
              data!.recentIncidents.map((inc, i) => (
                <View key={inc.id}>
                  {i > 0 ? <Divider /> : null}
                  <RowLink accessibilityLabel={`${humanize(inc.errorType)} incident`} onPress={() => router.push("/incidents")}>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                      <StatusBadge label={inc.errorType} tone="danger" />
                      <StatusBadge label={inc.resolutionStatus} />
                    </View>
                    <Text style={{ ...sans(), fontSize: 13, color: colors.ink2, lineHeight: 18 }} numberOfLines={2}>
                      {inc.whatWentWrong}
                    </Text>
                    {inc.sample ? (
                      <Text style={{ ...mono(500), fontSize: 11, color: colors.muted }}>{inc.sample.sampleCode}</Text>
                    ) : null}
                  </RowLink>
                </View>
              ))
            )}
          </Panel>

          {rules.length > 0 ? (
            <Panel>
              <PanelHeader title="Incidents by rule" subtitle="All recorded incidents, open and resolved" />
              <View style={{ padding: metrics.space4 }}>
                <BarList data={rules} onPressItem={() => router.push("/incidents")} />
              </View>
            </Panel>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

/** Two-series daily bars for the 14-day activity chart, with a legend. */
function ActivityBars({ activity }: { activity: DashboardData["activity"] }) {
  const { colors, mode } = useTheme();
  // The web chart series (--chart-1, --chart-2), validated for both themes.
  const c1 = mode === "night" ? "#00afaf" : "#007d9e";
  const c2 = mode === "night" ? "#dd7b2b" : "#cf5604";
  const max = Math.max(1, ...activity.events, ...activity.registrations);
  const totalEvents = activity.events.reduce((a, b) => a + b, 0);
  const totalRegs = activity.registrations.reduce((a, b) => a + b, 0);
  const H = 96;

  if (totalEvents + totalRegs === 0) {
    return (
      <Text style={{ ...sans(), fontSize: 13, color: colors.muted, padding: metrics.space4 }}>
        No custody activity in the last 14 days.
      </Text>
    );
  }

  return (
    <View
      style={{ padding: metrics.space4, gap: metrics.space3 }}
      accessible
      accessibilityLabel={`Last 14 days: ${totalEvents} custody events and ${totalRegs} registrations.`}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-end", height: H, gap: 3 }}>
        {activity.days.map((d, i) => (
          <View key={d} style={{ flex: 1, flexDirection: "row", alignItems: "flex-end", gap: 1, height: H }}>
            <View style={{ flex: 1, height: (activity.events[i] / max) * H, minHeight: activity.events[i] ? 2 : 0, backgroundColor: c1 }} />
            <View style={{ flex: 1, height: (activity.registrations[i] / max) * H, minHeight: activity.registrations[i] ? 2 : 0, backgroundColor: c2 }} />
          </View>
        ))}
      </View>
      <View style={{ height: 1, backgroundColor: colors.rule }} />
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ ...mono(400), fontSize: 10, color: colors.muted }}>{activity.days[0]?.slice(5)}</Text>
        <Text style={{ ...mono(400), fontSize: 10, color: colors.muted }}>{activity.days[activity.days.length - 1]?.slice(5)}</Text>
      </View>
      <View style={{ flexDirection: "row", gap: metrics.space4, flexWrap: "wrap" }}>
        <Legend color={c1} label={`Custody events (${totalEvents})`} />
        <Legend color={c2} label={`Registrations (${totalRegs})`} />
      </View>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 10, height: 10, backgroundColor: color }} />
      <Text style={{ ...mono(400), fontSize: 11, color: colors.ink2 }}>{label}</Text>
    </View>
  );
}
