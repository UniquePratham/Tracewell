import React, { useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { api, describeError, idempotencyKey } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useLoad } from "../../lib/useLoad";
import { useTheme } from "../../theme/ThemeProvider";
import {
  Button,
  Caption,
  Divider,
  EmptyState,
  Field,
  LoadError,
  Loading,
  Notice,
  Panel,
  PanelHeader,
  RowLink,
  StatusBadge,
  Tabs,
} from "../../components/ui";
import { metrics, mono, sans } from "../../theme/tokens";

export interface TransferItem {
  id: string;
  transferRef: string;
  status: string;
  expectedSampleCode: string;
  expectedSealId: string | null;
  sethuTransferStatus: string;
  createdAt: string;
  expiresAt: string;
  sample: { id: string; sampleCode: string; currentStage: string; sealId: string | null };
  fromOrg: { code: string; name: string };
  toOrg: { code: string; name: string };
  acknowledgements: Array<{
    id: string;
    partyRole: string;
    decision: string;
    acknowledgedAt: string;
    actor: { name: string; role: string };
  }>;
}

type TabId = "send" | "receive";

/**
 * Custody transfers, as on the web: "Send" for roles that initiate, and
 * "Receive and pick up" for the courier and the receiving lab. A tab the role
 * may not use is not shown.
 */
export default function TransfersScreen() {
  const { can } = useAuth();
  const params = useLocalSearchParams<{ tab?: string; sampleId?: string }>();
  const canSend = can("transfer:initiate");
  const canReceive = can("transfer:receive") || can("transfer:pickup");
  const tabs = [
    ...(canSend ? [{ id: "send" as const, label: "Send", icon: "paper-plane-outline" as const }] : []),
    ...(canReceive ? [{ id: "receive" as const, label: "Receive and pick up", icon: "cube-outline" as const }] : []),
  ];
  const [tab, setTab] = useState<TabId>(
    params.tab === "send" && canSend ? "send" : canReceive ? "receive" : "send"
  );
  useEffect(() => {
    if (params.tab === "send" && canSend) setTab("send");
  }, [params.tab, params.sampleId, canSend]);

  const { colors } = useTheme();

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <View style={{ paddingHorizontal: metrics.space4, paddingTop: metrics.space3, gap: 4 }}>
        <Text style={{ ...sans(), fontSize: 13, color: colors.muted, lineHeight: 18 }}>
          Two-party handover: custody moves only after the receiver scans and acknowledges.
        </Text>
      </View>
      {tabs.length > 1 ? (
        <View style={{ paddingHorizontal: metrics.space4, paddingTop: metrics.space2 }}>
          <Tabs<TabId> label="Transfer workspace" value={tab} onChange={setTab} tabs={tabs} />
        </View>
      ) : null}
      {tab === "send" && canSend ? <SendPanel preselectSampleId={params.sampleId} /> : null}
      {tab === "receive" && canReceive ? <ReceivePanel /> : null}
    </View>
  );
}

function ReceivePanel() {
  const { colors } = useTheme();
  const router = useRouter();
  const { data, error, loading, refreshing, refresh } = useLoad<{ transfers: TransferItem[] }>("/api/transfers");
  const list = data?.transfers ?? [];
  const pending = list.filter((t) => t.status === "PENDING");
  const rest = list.filter((t) => t.status !== "PENDING");

  if (loading) return <Loading label="Loading transfers" />;

  const row = (t: TransferItem) => (
    <RowLink key={t.id} accessibilityLabel={`${t.transferRef}, ${t.status}`} onPress={() => router.push(`/transfer/${encodeURIComponent(t.id)}`)}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <Text style={{ ...mono(700), fontSize: 13, color: colors.ink, flexShrink: 1 }} numberOfLines={1}>
          {t.transferRef} ({t.sample.sampleCode})
        </Text>
        <StatusBadge label={t.status} />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
        <Text style={{ ...mono(400), fontSize: 11, color: colors.muted }}>
          {t.fromOrg.code} to {t.toOrg.code}
        </Text>
        <Text style={{ ...mono(400), fontSize: 11, color: colors.muted }}>Sethu: {t.sethuTransferStatus}</Text>
      </View>
    </RowLink>
  );

  return (
    <ScrollView
      contentContainerStyle={{ padding: metrics.space4, gap: metrics.space4, paddingBottom: metrics.space8 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.accent} colors={[colors.accent]} />}
    >
      {error ? <LoadError message={error} onRetry={() => void refresh()} /> : null}
      <Button label="Scan a transfer QR" icon="qr-code-outline" variant="secondary" onPress={() => router.push("/scan")} />
      <Panel>
        <PanelHeader title={`Awaiting action (${pending.length})`} subtitle="Pending handovers you can pick up or receive" />
        {pending.length === 0 ? (
          <Text style={{ ...sans(), fontSize: 13, color: colors.muted, padding: metrics.space4 }}>No pending transfers.</Text>
        ) : (
          pending.map((t, i) => (
            <View key={t.id}>
              {i > 0 ? <Divider /> : null}
              {row(t)}
            </View>
          ))
        )}
      </Panel>
      <Panel>
        <PanelHeader title={`Custody transfers (${rest.length})`} />
        {rest.length === 0 ? (
          <EmptyState icon="swap-horizontal-outline" title="No custody transfers recorded yet." />
        ) : (
          rest.map((t, i) => (
            <View key={t.id}>
              {i > 0 ? <Divider /> : null}
              {row(t)}
            </View>
          ))
        )}
      </Panel>
    </ScrollView>
  );
}

interface SampleOption {
  id: string;
  sampleCode: string;
  currentStage: string;
  sealId: string | null;
}
interface OrgOption {
  id: string;
  code: string;
  name: string;
  orgType: string;
  isAuthorised: boolean;
}

/** Stages a transfer may start from (sealed, or back out of a lab). */
const SENDABLE = new Set(["SEALED", "RECEIVED", "VERIFIED", "PROCESSING", "TESTED", "RESULT_PUBLISHED"]);

function SendPanel({ preselectSampleId }: { preselectSampleId?: string }) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const samples = useLoad<{ samples: SampleOption[] }>("/api/samples");
  const orgs = useLoad<{ organisations: OrgOption[] }>("/api/organisations");
  const [sampleId, setSampleId] = useState<string | null>(preselectSampleId ?? null);
  const [toOrgId, setToOrgId] = useState<string | null>(null);
  const [notes, setNotes] = useState("Dispatched under cold-chain custody");
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; whyBlocked?: string; howToResolve?: string } | null>(null);
  const [result, setResult] = useState<{ transferRef: string; qrPayload: string; qrDataUrl: string } | null>(null);

  useEffect(() => {
    if (preselectSampleId) setSampleId(preselectSampleId);
  }, [preselectSampleId]);

  const sampleList = samples.data?.samples ?? [];
  const eligible = sampleList.filter((s) => SENDABLE.has(s.currentStage));
  const shownSamples = showAll ? sampleList : eligible;
  const orgList = useMemo(
    () => (orgs.data?.organisations ?? []).filter((o) => o.code !== user?.organisationCode),
    [orgs.data, user?.organisationCode]
  );
  useEffect(() => {
    if (!toOrgId && orgList.length > 0) setToOrgId((orgList.find((o) => o.code === "LAB-B") ?? orgList[0]).id);
  }, [orgList, toOrgId]);
  useEffect(() => {
    if (!sampleId && eligible[0]) setSampleId(eligible[0].id);
  }, [eligible, sampleId]);

  async function submit() {
    if (!sampleId || !toOrgId || busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const d = await api<{ transfer: { transferRef: string }; qrPayload: string; qrDataUrl: string }>("/api/transfers", {
        method: "POST",
        headers: { "x-idempotency-key": idempotencyKey(`trf-${sampleId}-${toOrgId}`) },
        body: { sampleId, toOrgId, notes },
      });
      setResult({ transferRef: d.transfer.transferRef, qrPayload: d.qrPayload, qrDataUrl: d.qrDataUrl });
      void samples.reload();
    } catch (err) {
      const e = describeError(err, "Transfer blocked");
      setError({ message: e.title, whyBlocked: e.whyBlocked, howToResolve: e.howToResolve });
    } finally {
      setBusy(false);
    }
  }

  if (samples.loading || orgs.loading) return <Loading label="Loading samples and organisations" />;

  const selectedSample = sampleList.find((s) => s.id === sampleId);

  return (
    <ScrollView contentContainerStyle={{ padding: metrics.space4, gap: metrics.space4, paddingBottom: metrics.space8 }} keyboardShouldPersistTaps="handled">
      {samples.error ? <LoadError message={samples.error} onRetry={() => void samples.refresh()} /> : null}
      {orgs.error ? <LoadError message={orgs.error} onRetry={() => void orgs.refresh()} /> : null}

      {result ? (
        <Panel>
          <PanelHeader title={`Pending transfer created: ${result.transferRef}`} right={<StatusBadge label="PENDING" />} />
          <View style={{ padding: metrics.space4, gap: metrics.space3, alignItems: "center" }}>
            <Image source={{ uri: result.qrDataUrl }} style={{ width: 200, height: 200, backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: colors.inkRule }} contentFit="contain" accessibilityLabel="Transfer QR" />
            <Text style={{ ...sans(), fontSize: 13, color: colors.ink2, textAlign: "center" }}>
              Have Transport Personnel or the Receiving Lab scan this transfer code:
            </Text>
            <Text selectable style={{ ...mono(700), fontSize: 12, color: colors.ink, borderWidth: 2, borderColor: colors.rule, backgroundColor: colors.paper2, padding: metrics.space2 }}>
              {result.qrPayload}
            </Text>
            <Button label="Send another" variant="secondary" onPress={() => setResult(null)} />
          </View>
        </Panel>
      ) : null}

      {error ? (
        <Notice tone="danger" title={`Transfer blocked: ${error.message}`} whyBlocked={error.whyBlocked} resolution={error.howToResolve} />
      ) : null}

      <Panel>
        <PanelHeader title="Dispatch sample to receiving organisation" />
        <View style={{ padding: metrics.space4, gap: metrics.space3 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Caption>Sample (must be SEALED or post-reception)</Caption>
            <Pressable accessibilityRole="button" onPress={() => setShowAll((v) => !v)} hitSlop={8}>
              <Text style={{ ...mono(500), fontSize: 11, color: colors.accent }}>{showAll ? "Eligible only" : "Show all"}</Text>
            </Pressable>
          </View>
          {shownSamples.length === 0 ? (
            <Text style={{ ...sans(), fontSize: 13, color: colors.muted }}>
              No samples are ready to send. A sample must be sealed first.
            </Text>
          ) : (
            <View style={{ borderWidth: metrics.borderBar, borderColor: colors.rule }}>
              {shownSamples.slice(0, 30).map((s, i) => (
                <Option
                  key={s.id}
                  first={i === 0}
                  selected={sampleId === s.id}
                  onPress={() => setSampleId(s.id)}
                  title={s.sampleCode}
                  detail={`${s.currentStage} · Seal: ${s.sealId ?? "NONE"}`}
                />
              ))}
            </View>
          )}

          <Caption>Receiving organisation</Caption>
          <View style={{ borderWidth: metrics.borderBar, borderColor: colors.rule }}>
            {orgList.map((o, i) => (
              <Option
                key={o.id}
                first={i === 0}
                selected={toOrgId === o.id}
                onPress={() => setToOrgId(o.id)}
                title={`${o.code} — ${o.name}`}
                detail={`${o.orgType}${o.isAuthorised ? "" : " [UNAUTHORISED]"}`}
                warn={!o.isAuthorised}
              />
            ))}
          </View>

          <Field label="Handover notes" value={notes} onChangeText={setNotes} autoCapitalize="sentences" />

          <Button
            label={busy ? "Generating…" : "Generate pending transfer and QR"}
            icon="qr-code-outline"
            loading={busy}
            disabled={!sampleId || !toOrgId}
            onPress={() => void submit()}
          />
          {selectedSample ? (
            <Pressable accessibilityRole="link" onPress={() => router.push(`/sample/${encodeURIComponent(selectedSample.sampleCode)}`)}>
              <Text style={{ ...mono(500), fontSize: 11, color: colors.accent, textDecorationLine: "underline" }}>
                Open {selectedSample.sampleCode}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </Panel>
    </ScrollView>
  );
}

function Option({
  title,
  detail,
  selected,
  onPress,
  first,
  warn,
}: {
  title: string;
  detail: string;
  selected: boolean;
  onPress: () => void;
  first: boolean;
  warn?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: metrics.space2,
        paddingHorizontal: metrics.space3,
        paddingVertical: 10,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.rule,
        backgroundColor: selected ? colors.infoBg : pressed ? colors.paper2 : colors.paper3,
      })}
    >
      <Ionicons name={selected ? "radio-button-on" : "radio-button-off"} size={18} color={selected ? colors.accent : colors.muted} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ ...mono(700), fontSize: 12, color: colors.ink }} numberOfLines={1}>{title}</Text>
        <Text style={{ ...mono(400), fontSize: 11, color: warn ? colors.dangerFg : colors.muted }} numberOfLines={1}>{detail}</Text>
      </View>
    </Pressable>
  );
}
