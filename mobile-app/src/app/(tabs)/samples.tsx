import React, { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { humanize, LIFECYCLE_STAGES } from "../../lib/rbac";
import { useLoad } from "../../lib/useLoad";
import { useTheme } from "../../theme/ThemeProvider";
import { Chip, EmptyState, LoadError, Loading, StatusBadge } from "../../components/ui";
import { metrics, mono, sans } from "../../theme/tokens";

interface SampleRow {
  id: string;
  sampleCode: string;
  category: string;
  currentStage: string;
  verificationStatus: string;
  sealId: string | null;
  sealIntact: boolean;
  sampleType: { name: string };
  currentOrg: { code: string } | null;
  _count: { incidents: number; evidence: number; credentials: number };
}

/**
 * The web "Sample registry": search by Sample ID or Seal ID and filter by
 * stage. Filtering runs on the loaded list so it answers as the operator types.
 */
export default function SamplesScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { data, error, loading, refreshing, refresh } = useLoad<{ samples: SampleRow[] }>("/api/samples");
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<string | null>(null);

  const all = data?.samples ?? [];
  const rows = useMemo(() => {
    const q = query.trim().toUpperCase();
    return all.filter(
      (s) =>
        (!stage || s.currentStage === stage) &&
        (!q || s.sampleCode.toUpperCase().includes(q) || (s.sealId ?? "").toUpperCase().includes(q))
    );
  }, [all, query, stage]);
  const presentStages = LIFECYCLE_STAGES.filter((st) => all.some((s) => s.currentStage === st));
  const filtersActive = Boolean(stage || query.trim());

  if (loading) return <Loading label="Loading samples" />;

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={{ padding: metrics.space4, gap: metrics.space2, paddingBottom: metrics.space8 }}
      data={rows}
      keyExtractor={(item) => item.id}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.accent} colors={[colors.accent]} />
      }
      ListHeaderComponent={
        <View style={{ gap: metrics.space3, marginBottom: metrics.space2 }}>
          {error ? <LoadError message={error} onRetry={() => void refresh()} /> : null}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              borderWidth: metrics.borderBar,
              borderColor: colors.inkRule,
              backgroundColor: colors.paper3,
              paddingLeft: metrics.space3,
            }}
          >
            <Ionicons name="search" size={16} color={colors.muted} />
            <TextInput
              accessibilityLabel="Search Sample ID or Seal ID"
              value={query}
              onChangeText={setQuery}
              placeholder="Search Sample ID or Seal ID..."
              placeholderTextColor={colors.muted}
              autoCapitalize="characters"
              autoCorrect={false}
              style={{ flex: 1, minHeight: metrics.touch, paddingHorizontal: metrics.space2, ...mono(400), fontSize: 13, color: colors.ink }}
            />
            {query ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={() => setQuery("")}
                style={{ width: metrics.touch, height: metrics.touch, alignItems: "center", justifyContent: "center" }}
              >
                <Ionicons name="close-circle" size={18} color={colors.muted} />
              </Pressable>
            ) : null}
          </View>
          {presentStages.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              <Chip label="All stages" selected={!stage} onPress={() => setStage(null)} />
              {presentStages.map((st) => (
                <Chip key={st} label={humanize(st)} selected={stage === st} onPress={() => setStage(stage === st ? null : st)} />
              ))}
            </ScrollView>
          ) : null}
          <Text style={{ ...mono(400), fontSize: 11, color: colors.muted }}>
            {filtersActive ? `${rows.length} of ${all.length}` : all.length} sample{all.length === 1 ? "" : "s"} · select one to open its Digital Evidence Twin
          </Text>
        </View>
      }
      ListEmptyComponent={
        filtersActive ? (
          <View style={{ alignItems: "center", gap: metrics.space2 }}>
            <EmptyState icon="search-outline" title="No samples match these filters." />
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setQuery("");
                setStage(null);
              }}
            >
              <Text style={{ ...mono(700), fontSize: 12, color: colors.accent, textDecorationLine: "underline" }}>
                Clear filters
              </Text>
            </Pressable>
          </View>
        ) : (
          <EmptyState
            icon="flask-outline"
            title="No samples yet"
            detail="Samples your organisation has registered, holds, or has handed over appear here."
          />
        )
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${item.sampleCode}, ${humanize(item.currentStage)}`}
          onPress={() => router.push(`/sample/${encodeURIComponent(item.sampleCode)}`)}
          style={({ pressed }) => ({
            borderWidth: metrics.borderBar,
            borderColor: colors.inkRule,
            backgroundColor: pressed ? colors.paper2 : colors.paper3,
            padding: metrics.space3,
            gap: metrics.space2,
          })}
        >
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: metrics.space2 }}>
            <Text style={{ ...mono(700), fontSize: 14, color: colors.accent, flexShrink: 1 }} numberOfLines={1}>
              {item.sampleCode}
            </Text>
            <Ionicons name="chevron-forward" size={15} color={colors.muted} />
          </View>
          <Text style={{ ...sans(), fontSize: 13, color: colors.ink2 }} numberOfLines={1}>
            {item.sampleType.name} · {item.currentOrg?.code ?? "Unassigned"}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            <StatusBadge label={item.currentStage} />
            <StatusBadge label={item.verificationStatus} />
            {!item.sealIntact ? <StatusBadge label="SEAL BROKEN" tone="danger" /> : null}
            {item._count.incidents > 0 ? (
              <StatusBadge
                label={`${item._count.incidents} incident${item._count.incidents === 1 ? "" : "s"}`}
                tone="danger"
              />
            ) : null}
          </View>
        </Pressable>
      )}
    />
  );
}
