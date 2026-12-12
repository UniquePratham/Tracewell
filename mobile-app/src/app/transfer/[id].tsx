import React, { useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api, describeError } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { roleLabel } from "../../lib/rbac";
import { useLoad } from "../../lib/useLoad";
import { useTheme } from "../../theme/ThemeProvider";
import {
  Button,
  Caption,
  EmptyState,
  Field,
  KeyValue,
  Loading,
  Notice,
  Panel,
  PanelHeader,
  StatusBadge,
} from "../../components/ui";
import { KeyboardAwareScreen } from "../../components/KeyboardAwareScreen";
import { QrScannerModal } from "../../components/QrScannerModal";
import { metrics, mono, sans, type Tone } from "../../theme/tokens";
import type { TransferItem } from "../(tabs)/transfers";

type Decision = "CARRIER_PICKUP" | "ACCEPTED" | "REJECTED" | "DISPUTED";

/**
 * Verify handover: the web's "Receive and pick up" workbench for one
 * transfer. The courier confirms pickup; the receiving lab scans the sample
 * and its seal before accepting, rejecting or disputing. A wrong sample code
 * is blocked by the server and opens a SAMPLE_ID_MISMATCH incident.
 */
export default function TransferScreen() {
  const { colors } = useTheme();
  const { can } = useAuth();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  // The list endpoint, not /api/transfers/[id]: the list scope includes the
  // courier's pickup queue, while the single-transfer endpoint only answers
  // once the courier has acted on it.
  const { data: list, error, loading, refreshing, refresh, reload } = useLoad<{ transfers: TransferItem[] }>(
    id ? "/api/transfers" : null
  );
  const found = list?.transfers.find((x) => x.id === id || x.transferRef === id);
  const data = found ? { transfer: found } : null;

  const [scannedSampleCode, setScannedSampleCode] = useState("");
  const [scannedSealId, setScannedSealId] = useState("");
  const [sealIntact, setSealIntact] = useState(true);
  const [remarks, setRemarks] = useState("");
  const [scanFor, setScanFor] = useState<"sample" | "seal" | null>(null);
  const [busy, setBusy] = useState<Decision | null>(null);
  const [feedback, setFeedback] = useState<{ tone: Tone; title: string; whyBlocked?: string; resolution?: string } | null>(null);

  if (loading) return <Loading label="Loading transfer" />;
  if (!data) {
    return (
      <View style={{ flex: 1, padding: metrics.space4, backgroundColor: colors.paper }}>
        <Panel>
          <EmptyState icon="help-circle-outline" title="Transfer not found" detail={error ?? "It is not one your organisation sends, carries or receives."} />
        </Panel>
      </View>
    );
  }

  const t = data.transfer;
  const pending = t.status === "PENDING";
  const pickedUp = t.acknowledgements.some((a) => a.decision === "CARRIER_PICKUP");
  const canPickup = can("transfer:pickup") && pending && !pickedUp;
  const canReceive = can("transfer:receive") && pending;

  async function onScanned(raw: string) {
    const target = scanFor;
    setScanFor(null);
    if (target === "seal") {
      setScannedSealId(raw.trim());
      return;
    }
    // A sample label carries an opaque QR token; turn it into the sample code
    // the server compares against the expected one.
    try {
      const d = await api<{ kind: string; sample?: { sampleCode: string } }>(
        `/api/qr/resolve?code=${encodeURIComponent(raw)}`
      );
      setScannedSampleCode(d.sample?.sampleCode ?? raw.trim());
    } catch {
      setScannedSampleCode(raw.trim());
    }
  }

  async function submit(decision: Decision) {
    if (busy) return;
    const code = decision === "CARRIER_PICKUP" ? scannedSampleCode.trim() || t.expectedSampleCode : scannedSampleCode.trim();
    if (!code) {
      setFeedback({ tone: "warning", title: "Scan or type the sample code on the label first." });
      return;
    }
    setBusy(decision);
    setFeedback(null);
    try {
      const d = await api<{ transfer: { transferRef: string } }>(`/api/transfers/${encodeURIComponent(t.id)}/acknowledge`, {
        method: "POST",
        body: {
          decision,
          scannedSampleCode: code,
          scannedSealId: scannedSealId.trim() || undefined,
          sealIntact,
          remarks: remarks.trim() || undefined,
        },
      });
      setFeedback({ tone: "success", title: `Transfer ${d.transfer.transferRef} updated: ${decision}` });
    } catch (err) {
      const e = describeError(err, "Handover blocked by Error Prevention Engine");
      setFeedback({ tone: "danger", title: e.title, whyBlocked: e.whyBlocked, resolution: e.howToResolve });
    } finally {
      await reload();
      setBusy(null);
    }
  }

  return (
    <KeyboardAwareScreen contentContainerStyle={{ gap: metrics.space4 }}>
      <Stack.Screen options={{ title: t.transferRef }} />
      <View style={{ gap: 4 }}>
        <Text style={{ ...mono(800), fontSize: 20, color: colors.ink }} selectable>{t.transferRef}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <StatusBadge label={t.status} />
          <Text style={{ ...mono(500), fontSize: 12, color: colors.ink2 }}>
            {t.fromOrg.code} to {t.toOrg.code}
          </Text>
        </View>
      </View>

      {feedback ? <Notice tone={feedback.tone} title={feedback.title} whyBlocked={feedback.whyBlocked} resolution={feedback.resolution} /> : null}

      <Panel>
        <PanelHeader title="Handover" />
        <View style={{ padding: metrics.space4, gap: metrics.space2 }}>
          <KeyValue label="Expected sample" value={t.expectedSampleCode} />
          <KeyValue label="Expected seal" value={t.expectedSealId ?? "NONE"} />
          <KeyValue label="Sample stage" right={<StatusBadge label={t.sample.currentStage} />} />
          <KeyValue label="Sethu transfer" value={t.sethuTransferStatus} />
          <KeyValue label="Expires" value={new Date(t.expiresAt).toLocaleString()} />
          <Pressable accessibilityRole="link" onPress={() => router.push(`/sample/${encodeURIComponent(t.sample.sampleCode)}`)}>
            <Text style={{ ...mono(500), fontSize: 12, color: colors.accent, textDecorationLine: "underline" }}>
              Open {t.sample.sampleCode}
            </Text>
          </Pressable>
        </View>
      </Panel>

      {canPickup || canReceive ? (
        <Panel>
          <PanelHeader
            title={canReceive ? `Verify handover: ${t.transferRef}` : "Confirm pickup"}
            subtitle={
              canReceive
                ? "Scan incoming physical specimen to verify Sample ID and tamper seal before accepting"
                : "Confirm you are carrying this sample; it moves to IN_TRANSIT"
            }
          />
          <View style={{ padding: metrics.space4, gap: metrics.space3 }}>
            <Field
              label="Scanned sample code"
              value={scannedSampleCode}
              onChangeText={setScannedSampleCode}
              placeholder={canReceive ? "Scan the sample QR" : t.expectedSampleCode}
              autoCapitalize="characters"
              right={<ScanButton label="Scan sample QR" onPress={() => setScanFor("sample")} />}
            />
            <Field
              label="Observed seal ID"
              value={scannedSealId}
              onChangeText={setScannedSealId}
              placeholder={t.expectedSealId ?? "Seal ID on the bag"}
              autoCapitalize="characters"
            />
            <View style={{ flexDirection: "row", alignItems: "center", gap: metrics.space3 }}>
              <Switch
                value={sealIntact}
                onValueChange={setSealIntact}
                accessibilityLabel="Physical tamper-evident seal is intact and undamaged"
                trackColor={{ true: colors.accent, false: colors.rule }}
              />
              <Text style={{ ...sans(), fontSize: 13, color: colors.ink2, flex: 1 }}>
                Physical tamper-evident seal is intact and undamaged
              </Text>
            </View>
            <Field label="Remarks (optional)" value={remarks} onChangeText={setRemarks} autoCapitalize="sentences" />

            {canPickup ? (
              <Button
                label="Transport pickup (in transit)"
                icon="car-outline"
                variant={canReceive ? "secondary" : "primary"}
                loading={busy === "CARRIER_PICKUP"}
                onPress={() => void submit("CARRIER_PICKUP")}
              />
            ) : null}
            {canReceive ? (
              <>
                <Button label="Accept custody" icon="checkmark-done-outline" loading={busy === "ACCEPTED"} onPress={() => void submit("ACCEPTED")} />
                <View style={{ flexDirection: "row", gap: metrics.space2 }}>
                  <Button style={{ flex: 1 }} label="Reject" variant="danger" loading={busy === "REJECTED"} onPress={() => void submit("REJECTED")} />
                  <Button style={{ flex: 1 }} label="Dispute" variant="secondary" loading={busy === "DISPUTED"} onPress={() => void submit("DISPUTED")} />
                </View>
              </>
            ) : null}
          </View>
        </Panel>
      ) : pending && pickedUp && can("transfer:pickup") && !can("transfer:receive") ? (
        <Notice tone="info" title="Picked up. The receiving lab completes the handover when it scans the sample." />
      ) : null}

      <Panel>
        <PanelHeader title={`Acknowledgements (${t.acknowledgements.length})`} />
        {t.acknowledgements.length === 0 ? (
          <Text style={{ ...sans(), fontSize: 13, color: colors.muted, padding: metrics.space4 }}>No party has acted on this transfer yet.</Text>
        ) : (
          <View style={{ padding: metrics.space4, gap: metrics.space3 }}>
            {t.acknowledgements.map((a) => (
              <View key={a.id} style={{ flexDirection: "row", gap: metrics.space2 }}>
                <Ionicons name="ellipse" size={8} color={colors.accent} style={{ marginTop: 5 }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <StatusBadge label={a.decision} />
                    <Caption>{a.partyRole}</Caption>
                  </View>
                  <Text style={{ ...sans(), fontSize: 12, color: colors.ink2 }}>
                    {a.actor.name} · {roleLabel(a.actor.role)}
                  </Text>
                  <Caption>{new Date(a.acknowledgedAt).toLocaleString()}</Caption>
                </View>
              </View>
            ))}
          </View>
        )}
      </Panel>

      <QrScannerModal
        visible={scanFor !== null}
        title={scanFor === "seal" ? "Scan the seal" : "Scan the sample label"}
        onClose={() => setScanFor(null)}
        onScanned={(d) => void onScanned(d)}
      />
      {refreshing ? null : <RefreshHint onPress={() => void refresh()} />}
    </KeyboardAwareScreen>
  );
}

function ScanButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: metrics.touch,
        height: metrics.touch,
        alignItems: "center",
        justifyContent: "center",
        borderLeftWidth: metrics.borderBar,
        borderLeftColor: colors.inkRule,
        backgroundColor: pressed ? colors.paper2 : colors.paper3,
      })}
    >
      <Ionicons name="qr-code-outline" size={18} color={colors.accent} />
    </Pressable>
  );
}

function RefreshHint({ onPress }: { onPress: () => void }) {
  return <Button label="Refresh" variant="ghost" compact icon="refresh-outline" onPress={onPress} />;
}
