import React, { useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { api, API_BASE, describeError, idempotencyKey } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import {
  assetPhase,
  EVIDENCE_TYPES,
  humanize,
  LIFECYCLE_STAGES,
  NEXT_STAGE,
  roleLabel,
  sethuPhaseView,
  STAGE_PERMISSION,
} from "../../lib/rbac";
import { useLoad } from "../../lib/useLoad";
import { useTheme } from "../../theme/ThemeProvider";
import {
  Button,
  Caption,
  Chip,
  Divider,
  EmptyState,
  Field,
  KeyValue,
  Loading,
  Notice,
  Panel,
  PanelHeader,
  RowLink,
  StatusBadge,
  Tabs,
} from "../../components/ui";
import { metrics, mono, sans, type Tone } from "../../theme/tokens";

interface Twin {
  qrPayload: string;
  qrDataUrl: string;
  evidenceGate: {
    nextStage: string | null;
    requiredEvidenceTypes: string[];
    missingEvidenceTypes: string[];
    satisfied: boolean;
  };
  chainVerification: { valid: boolean; checkedCount: number; reason?: string };
  sample: {
    id: string;
    sampleCode: string;
    qrToken: string;
    category: string;
    currentStage: string;
    verificationStatus: string;
    sealId: string | null;
    sealIntact: boolean;
    sampleType: { name: string; minTempC: number | null; maxTempC: number | null };
    collectionOrg: { code: string; name: string; dids: Array<{ did: string }> };
    currentOrg: { code: string; name: string } | null;
    currentCustodian: { name: string; role: string } | null;
    parentSample: { sampleCode: string; currentStage: string } | null;
    childLineageEdges: Array<{
      id: string;
      childSample: { sampleCode: string; currentStage: string; currentOrg: { code: string } | null };
    }>;
    sethuAsset: {
      sethuAssetId: string;
      currentOwnerDid: string;
      metadataHash: string;
      syncStatus: string;
    } | null;
    events: Array<{
      id: string;
      sequenceNumber: number;
      eventType: string;
      timestamp: string;
      location: string | null;
      currentEventHash: string;
      actorUser?: { name: string; role: string } | null;
    }>;
    evidence: Array<{
      id: string;
      title: string;
      evidenceType: string;
      sha256: string;
      storageDriver: string;
      isSimulated: boolean;
      createdAt: string;
    }>;
    sensorReadings: Array<{
      id: string;
      temperatureC: number;
      withinThreshold: boolean;
      isSimulated: boolean;
      recordedAt: string;
    }>;
    credentials: Array<{ id: string; status: string }>;
    incidents: Array<{
      id: string;
      errorType: string;
      severity: string;
      whatWentWrong: string;
      whyBlocked: string;
      howToResolve: string;
      resolutionStatus: string;
    }>;
  };
}

type TabId = "overview" | "evidence" | "activity" | "lineage";
type Feedback = { tone: Tone; title: string; whyBlocked?: string; resolution?: string } | null;

/** The web's Digital Evidence Twin page, with the same four tabs. */
export default function SampleDetailScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ code: string }>();
  const code = params.code;
  const { data: twin, error, status, loading, refreshing, refresh, reload } = useLoad<Twin>(
    code ? `/api/samples/${encodeURIComponent(code)}` : null
  );
  const [tab, setTab] = useState<TabId>("overview");
  const [feedback, setFeedback] = useState<Feedback>(null);

  if (loading) return <Loading label="Resolving specimen" />;

  if (!twin) {
    const forbidden = status === 403;
    return (
      <View style={{ flex: 1, backgroundColor: colors.paper, padding: metrics.space4 }}>
        <Stack.Screen options={{ title: code ?? "Sample" }} />
        <Panel>
          <EmptyState
            icon={forbidden ? "lock-closed-outline" : "help-circle-outline"}
            title={
              forbidden
                ? "This sample is outside your organisation's custody"
                : status === 404
                  ? `No sample on record as “${code}”`
                  : "This sample could not be loaded"
            }
            detail={
              forbidden
                ? "Only organisations that have held or are receiving this sample can open its twin. A verifier or the public portal can still check its proof."
                : status === 404
                  ? "Check the code on the label or scan its QR. Sample codes look like TW-001-H2VL."
                  : (error ?? "The server did not return this sample. Try again in a moment.")
            }
          />
          <View style={{ padding: metrics.space4, paddingTop: 0 }}>
            <Button label="Try again" variant="secondary" icon="refresh-outline" onPress={() => void refresh()} />
          </View>
        </Panel>
      </View>
    );
  }

  const s = twin.sample;
  const openIncidents = s.incidents.filter((i) => i.resolutionStatus === "OPEN");

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={{ padding: metrics.space4, gap: metrics.space4, paddingBottom: metrics.space8 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.accent} colors={[colors.accent]} />
      }
    >
      <Stack.Screen options={{ title: s.sampleCode }} />

      <View style={{ gap: 4 }}>
        <Text style={{ ...mono(800), fontSize: 22, color: colors.ink, letterSpacing: -0.5 }} selectable>
          {s.sampleCode}
        </Text>
        <Text style={{ ...sans(), fontSize: 13, color: colors.muted }}>
          {humanize(s.category)} ({s.sampleType.name})
        </Text>
      </View>

      <Panel>
        <PanelHeader title="11-stage custody sequence" />
        <CustodyStepper currentStage={s.currentStage} />
      </Panel>

      {feedback ? (
        <Notice tone={feedback.tone} title={feedback.title} whyBlocked={feedback.whyBlocked} resolution={feedback.resolution} />
      ) : null}

      {openIncidents.length > 0 ? (
        <Panel style={{ borderColor: colors.dangerBorder }}>
          <PanelHeader
            icon="alert-circle-outline"
            title={`Active error prevention alerts (${openIncidents.length})`}
            subtitle="Blocked operational events requiring authorised review"
          />
          {openIncidents.map((inc, i) => (
            <View key={inc.id}>
              {i > 0 ? <Divider /> : null}
              <View style={{ padding: metrics.space4, gap: 6 }}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  <StatusBadge label={inc.errorType} tone="danger" />
                  <StatusBadge label={inc.severity} tone="danger" />
                </View>
                <Text style={{ ...mono(700), fontSize: 13, color: colors.ink, lineHeight: 18 }}>{inc.whatWentWrong}</Text>
                <Text style={{ ...sans(), fontSize: 13, color: colors.ink2, lineHeight: 18 }}>Why blocked: {inc.whyBlocked}</Text>
                <Text style={{ ...sans(), fontSize: 13, color: colors.muted, lineHeight: 18 }}>Resolution: {inc.howToResolve}</Text>
              </View>
            </View>
          ))}
        </Panel>
      ) : null}

      <Tabs<TabId>
        label="Sample twin sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview", icon: "grid-outline" },
          { id: "evidence", label: "Evidence", icon: "document-text-outline", count: s.evidence.length },
          { id: "activity", label: "Activity", icon: "pulse-outline", count: s.events.length },
          { id: "lineage", label: "Lineage", icon: "git-branch-outline" },
        ]}
      />

      {tab === "overview" ? <OverviewTab twin={twin} onFeedback={setFeedback} reload={reload} onShowEvidence={() => setTab("evidence")} /> : null}
      {tab === "evidence" ? <EvidenceTab twin={twin} onFeedback={setFeedback} reload={reload} /> : null}
      {tab === "activity" ? <ActivityTab twin={twin} reload={reload} /> : null}
      {tab === "lineage" ? <LineageTab twin={twin} /> : null}
    </ScrollView>
  );
}

/** The web `CustodyStepper`: done stages in ink, the current one in accent. */
function CustodyStepper({ currentStage }: { currentStage: string }) {
  const { colors } = useTheme();
  const currentIdx = LIFECYCLE_STAGES.indexOf(currentStage as never);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ padding: metrics.space3, gap: 6 }}
      accessibilityLabel={`Stage ${currentIdx + 1} of 11: ${humanize(currentStage)}`}
    >
      {LIFECYCLE_STAGES.map((stage, idx) => {
        const isDone = currentIdx > idx;
        const isCurrent = currentIdx === idx;
        return (
          <View
            key={stage}
            style={{
              width: 92,
              borderWidth: metrics.borderBar,
              borderColor: isCurrent ? colors.accent : isDone ? colors.inkRule : colors.rule,
              backgroundColor: isCurrent ? colors.accent : isDone ? colors.ink : colors.paper3,
              paddingHorizontal: 8,
              paddingVertical: 8,
            }}
          >
            <Text style={{ ...mono(700), fontSize: 10, color: isCurrent ? colors.accentInk : isDone ? colors.paper : colors.muted }}>
              {String(idx + 1).padStart(2, "0")}
            </Text>
            <Text
              numberOfLines={1}
              style={{ ...mono(500), fontSize: 10, marginTop: 4, color: isCurrent ? colors.accentInk : isDone ? colors.paper : colors.muted }}
            >
              {stage}
            </Text>
          </View>
        );
      })}
    </ScrollView>
  );
}

function OverviewTab({
  twin,
  onFeedback,
  reload,
  onShowEvidence,
}: {
  twin: Twin;
  onFeedback: (f: Feedback) => void;
  reload: () => Promise<void>;
  onShowEvidence: () => void;
}) {
  const { colors } = useTheme();
  const { user, can } = useAuth();
  const router = useRouter();
  const s = twin.sample;
  const nextStage = NEXT_STAGE[s.currentStage] ?? null;
  const required = nextStage ? STAGE_PERMISSION[nextStage] : undefined;
  const allowed = required ? can(required) : false;
  const [sealInput, setSealInput] = useState(s.sealId ?? "SEAL-TW-001");
  const [busy, setBusy] = useState<string | null>(null);
  const gate = twin.evidenceGate;
  const phase = s.sethuAsset ? sethuPhaseView(assetPhase(s.sethuAsset.syncStatus)) : null;

  async function advance() {
    if (!nextStage || busy) return;
    setBusy("advance");
    onFeedback(null);
    try {
      await api(`/api/samples/${encodeURIComponent(s.sampleCode)}`, {
        method: "PATCH",
        body: { targetStage: nextStage, sealId: nextStage === "SEALED" ? sealInput : undefined },
      });
      onFeedback({ tone: "success", title: `Transitioned to ${nextStage}` });
    } catch (err) {
      const d = describeError(err, "Stage change failed");
      const missing = d.missingEvidenceTypes ?? [];
      onFeedback({
        tone: "danger",
        title: d.title,
        whyBlocked: missing.length > 0 ? `Upload ${missing.join(", ")} in the Evidence tab, then retry.` : d.whyBlocked,
        resolution: d.howToResolve,
      });
    } finally {
      await reload();
      setBusy(null);
    }
  }

  async function registerAsset() {
    if (busy) return;
    setBusy("asset");
    onFeedback(null);
    try {
      const d = await api<{ asset: { sethuAssetId: string; syncStatus: string } }>(
        `/api/samples/${encodeURIComponent(s.id)}/sethu-asset`,
        { method: "POST" }
      );
      onFeedback({
        tone: "success",
        title: `Sethu asset ${d.asset.sethuAssetId} queued locally (${d.asset.syncStatus}). Ledger confirmation is pending; flush the outbox on the web Credentials page.`,
      });
    } catch (err) {
      onFeedback({ tone: "danger", title: describeError(err, "Asset registration failed").title });
    } finally {
      await reload();
      setBusy(null);
    }
  }

  return (
    <View style={{ gap: metrics.space4 }}>
      <Panel>
        <PanelHeader title="Current operational state" />
        <View style={{ padding: metrics.space4, gap: metrics.space2 }}>
          <KeyValue label="Lifecycle stage" right={<StatusBadge label={s.currentStage} />} />
          <KeyValue label="Custodian org" value={s.currentOrg?.code ?? s.collectionOrg.code} />
          <KeyValue label="Custodian officer" value={s.currentCustodian?.name ?? "Unassigned"} />
          <KeyValue
            label="Event hash chain"
            right={
              <StatusBadge
                label={twin.chainVerification.valid ? `VALID (${twin.chainVerification.checkedCount})` : "BROKEN"}
                tone={twin.chainVerification.valid ? "success" : "danger"}
              />
            }
          />

          {nextStage ? (
            <View style={{ gap: metrics.space3, borderTopWidth: metrics.borderBar, borderTopColor: colors.rule, paddingTop: metrics.space3, marginTop: metrics.space2 }}>
              {allowed && nextStage === "SEALED" ? (
                <Field label="Seal ID" value={sealInput} onChangeText={setSealInput} placeholder="Seal ID (e.g. SEAL-TW-001)" autoCapitalize="characters" />
              ) : null}

              {gate.requiredEvidenceTypes.length > 0 ? (
                <Notice
                  tone={gate.satisfied ? "success" : "warning"}
                  title={gate.satisfied ? `Evidence gate satisfied for ${nextStage}` : `Evidence required before ${nextStage}`}
                >
                  <Text style={{ ...sans(), fontSize: 12, color: gate.satisfied ? colors.successFg : colors.warningFg }}>
                    Required: {gate.requiredEvidenceTypes.join(", ")}
                  </Text>
                  {!gate.satisfied ? (
                    <Pressable accessibilityRole="button" onPress={onShowEvidence}>
                      <Text style={{ ...sans(600), fontSize: 12, color: colors.warningFg, textDecorationLine: "underline" }}>
                        Missing: {gate.missingEvidenceTypes.join(", ")}. Upload each type in the Evidence tab, then retry.
                      </Text>
                    </Pressable>
                  ) : null}
                </Notice>
              ) : null}

              {allowed ? (
                <Button
                  label={busy === "advance" ? "Advancing…" : `Advance to ${nextStage}`}
                  icon="arrow-forward-circle-outline"
                  loading={busy === "advance"}
                  onPress={() => void advance()}
                />
              ) : (
                <View style={{ flexDirection: "row", gap: 8, borderWidth: metrics.borderHair, borderColor: colors.rule, backgroundColor: colors.paper2, padding: metrics.space3 }}>
                  <Ionicons name="lock-closed-outline" size={14} color={colors.muted} style={{ marginTop: 2 }} />
                  <Text style={{ ...sans(), fontSize: 12, color: colors.muted, lineHeight: 17, flex: 1 }}>
                    Next stage is {nextStage}. Your role ({roleLabel(user?.role)}) cannot make this step; it needs the{" "}
                    {required} permission.
                  </Text>
                </View>
              )}
            </View>
          ) : (
            <Caption>This sample has completed its lifecycle.</Caption>
          )}
        </View>
      </Panel>

      <Panel>
        <PanelHeader title="Identity and opaque QR" />
        <View style={{ padding: metrics.space4, gap: metrics.space3 }}>
          <View style={{ flexDirection: "row", gap: metrics.space3 }}>
            <View style={{ flex: 1, minWidth: 0, gap: metrics.space2 }}>
              <View>
                <Caption>Sample ID</Caption>
                <Text style={{ ...mono(800), fontSize: 15, color: colors.ink }} selectable>{s.sampleCode}</Text>
              </View>
              <View>
                <Caption>QR token (opaque)</Caption>
                <Text style={{ ...mono(400), fontSize: 11, color: colors.ink2 }} numberOfLines={2} selectable>{s.qrToken}</Text>
              </View>
              <View>
                <Caption>Tamper seal</Caption>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <Text style={{ ...mono(500), fontSize: 12, color: colors.ink }}>{s.sealId ?? "Not sealed"}</Text>
                  <StatusBadge label={s.sealIntact ? "INTACT" : "BROKEN"} tone={s.sealIntact ? "success" : "danger"} />
                </View>
              </View>
            </View>
            <Image
              source={{ uri: twin.qrDataUrl }}
              accessibilityLabel={`QR for ${s.sampleCode}`}
              style={{ width: 112, height: 112, borderWidth: 2, borderColor: colors.inkRule, backgroundColor: "#FFFFFF" }}
              contentFit="contain"
            />
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: metrics.space2 }}>
            {can("transfer:initiate") ? (
              <Button
                compact
                label="Send a custody transfer"
                icon="swap-horizontal-outline"
                variant="secondary"
                onPress={() => router.push({ pathname: "/transfers", params: { tab: "send", sampleId: s.id } })}
              />
            ) : null}
            <Button
              compact
              label="Open public verification"
              icon="open-outline"
              variant="secondary"
              onPress={() => void Linking.openURL(`${API_BASE}/verify?token=${encodeURIComponent(s.qrToken)}`)}
            />
          </View>
        </View>
      </Panel>

      <Panel>
        <PanelHeader title="Sethu decentralised trust" subtitle="Distinguishes local DB state from Sethu ledger" />
        <View style={{ padding: metrics.space4, gap: metrics.space2 }}>
          <KeyValue label="Trust status" right={<StatusBadge label={s.verificationStatus} />} />
          <View>
            <Caption>Collection org DID</Caption>
            <Text style={{ ...mono(400), fontSize: 11, color: colors.ink2 }} numberOfLines={1} selectable>
              {s.collectionOrg.dids[0]?.did ?? "Not provisioned"}
            </Text>
          </View>
          {s.sethuAsset && phase ? (
            <View style={{ gap: 4, borderWidth: metrics.borderBar, borderColor: colors.inkRule, backgroundColor: colors.paper2, padding: metrics.space3 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <Text style={{ ...mono(700), fontSize: 11, color: colors.ink, flexShrink: 1 }} numberOfLines={1}>
                  {s.sethuAsset.sethuAssetId}
                </Text>
                <StatusBadge label={phase.label} tone={phase.tone} />
              </View>
              <Text style={{ ...sans(), fontSize: 12, color: colors.muted, lineHeight: 16 }}>{phase.detail}</Text>
              <Text style={{ ...mono(400), fontSize: 10, color: colors.muted }} numberOfLines={1}>
                Owner DID: {s.sethuAsset.currentOwnerDid}
              </Text>
              <Text style={{ ...mono(400), fontSize: 10, color: colors.muted }} numberOfLines={1}>
                Meta Hash: {s.sethuAsset.metadataHash}
              </Text>
            </View>
          ) : can("sethu:manage") ? (
            <Button
              label={busy === "asset" ? "Registering…" : "Register sample as Sethu asset"}
              loading={busy === "asset"}
              onPress={() => void registerAsset()}
            />
          ) : (
            <View style={{ borderWidth: metrics.borderBar, borderColor: colors.rule, backgroundColor: colors.paper2, padding: metrics.space3 }}>
              <Text style={{ ...sans(), fontSize: 12, color: colors.muted }}>
                Not registered on Sethu yet. A platform admin registers samples as Sethu assets.
              </Text>
            </View>
          )}
          <Caption>Sethu credentials: {s.credentials.length}</Caption>
        </View>
      </Panel>
    </View>
  );
}

function EvidenceTab({
  twin,
  onFeedback,
  reload,
}: {
  twin: Twin;
  onFeedback: (f: Feedback) => void;
  reload: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const { can } = useAuth();
  const s = twin.sample;
  const [evType, setEvType] = useState<string>(twin.evidenceGate.missingEvidenceTypes[0] ?? "SEAL_EVIDENCE");
  const [title, setTitle] = useState("Tamper Seal Evidence");
  const [file, setFile] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function pick(source: "camera" | "library") {
    const perm =
      source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      onFeedback({ tone: "warning", title: source === "camera" ? "Camera access is needed to photograph evidence." : "Photo library access is needed to attach evidence." });
      return;
    }
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    const mime = asset.mimeType ?? "image/jpeg";
    const ext = mime.split("/")[1] ?? "jpg";
    setFile({ uri: asset.uri, name: asset.fileName ?? `evidence-${Date.now()}.${ext}`, type: mime });
  }

  async function upload() {
    if (!file || busy) return;
    setBusy(true);
    onFeedback(null);
    try {
      const fd = new FormData();
      // React Native's FormData takes a { uri, name, type } file part.
      fd.append("file", file as unknown as Blob);
      fd.append("sampleId", s.id);
      fd.append("evidenceType", evType);
      fd.append("title", title);
      const d = await api<{ evidence: { evidenceType: string; sha256: string } }>("/api/evidence/upload", {
        method: "POST",
        body: fd,
        timeoutMs: 60000,
      });
      onFeedback({
        tone: "success",
        title: `Encrypted and stored ${d.evidence.evidenceType} (SHA-256 ${d.evidence.sha256.slice(0, 16)}…)`,
      });
      setFile(null);
    } catch (err) {
      onFeedback({ tone: "danger", title: describeError(err, "Evidence upload failed").title });
    } finally {
      await reload();
      setBusy(false);
    }
  }

  return (
    <Panel>
      <PanelHeader
        title={`Encrypted evidence vault (${s.evidence.length})`}
        subtitle="AES-256-GCM encrypted in private storage; SHA-256 verified on download"
      />
      <View style={{ padding: metrics.space4, gap: metrics.space3 }}>
        {can("evidence:upload") ? (
          <View style={{ gap: metrics.space3, borderWidth: metrics.borderBar, borderColor: colors.inkRule, backgroundColor: colors.paper2, padding: metrics.space3 }}>
            <Caption>Evidence type</Caption>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {EVIDENCE_TYPES.map((t) => (
                <Chip key={t} label={t} selected={evType === t} onPress={() => setEvType(t)} />
              ))}
            </View>
            <Field label="Title" value={title} onChangeText={setTitle} placeholder="Evidence title" autoCapitalize="sentences" />
            {file ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: metrics.space2 }}>
                <Image source={{ uri: file.uri }} style={{ width: 56, height: 56, borderWidth: 1, borderColor: colors.rule }} contentFit="cover" />
                <Text style={{ ...mono(400), fontSize: 11, color: colors.ink2, flex: 1 }} numberOfLines={2}>{file.name}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Remove file" onPress={() => setFile(null)} hitSlop={8}>
                  <Ionicons name="close-circle" size={20} color={colors.muted} />
                </Pressable>
              </View>
            ) : (
              <View style={{ flexDirection: "row", gap: metrics.space2 }}>
                <Button compact style={{ flex: 1 }} label="Take photo" icon="camera-outline" variant="secondary" onPress={() => void pick("camera")} />
                <Button compact style={{ flex: 1 }} label="Choose image" icon="image-outline" variant="secondary" onPress={() => void pick("library")} />
              </View>
            )}
            <Button
              label={busy ? "Encrypting and uploading…" : "Encrypt and upload evidence"}
              icon="lock-closed-outline"
              disabled={!file || !title.trim()}
              loading={busy}
              onPress={() => void upload()}
            />
          </View>
        ) : null}

        {s.evidence.length === 0 ? (
          <Text style={{ ...sans(), fontSize: 13, color: colors.muted }}>No evidence uploaded yet.</Text>
        ) : (
          s.evidence.map((ev, i) => (
            <View key={ev.id} style={{ gap: 3, paddingTop: i > 0 ? metrics.space3 : 0, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: colors.rule }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <Text style={{ ...mono(700), fontSize: 12, color: colors.ink, flexShrink: 1 }}>{ev.title}</Text>
                {ev.isSimulated ? <StatusBadge label="SIMULATED" tone="warning" /> : null}
              </View>
              <Text style={{ ...mono(400), fontSize: 11, color: colors.muted }} numberOfLines={1}>
                {ev.evidenceType} ({ev.storageDriver}) SHA-256 {ev.sha256.slice(0, 16)}…
              </Text>
              <Text style={{ ...mono(400), fontSize: 10, color: colors.muted }}>{new Date(ev.createdAt).toLocaleString()}</Text>
            </View>
          ))
        )}
      </View>
    </Panel>
  );
}

function ActivityTab({ twin, reload }: { twin: Twin; reload: () => Promise<void> }) {
  const { colors } = useTheme();
  const { can } = useAuth();
  const s = twin.sample;
  const [simTemp, setSimTemp] = useState("4.2");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Feedback>(null);
  const minC = s.sampleType.minTempC;
  const maxC = s.sampleType.maxTempC;
  const hasBand = minC != null && maxC != null;
  const readings = s.sensorReadings;
  const outside = readings.filter((r) => !r.withinThreshold).length;
  const events = s.events.slice().reverse();

  async function logReading() {
    if (busy) return;
    const value = Number(simTemp.replace(",", "."));
    if (!Number.isFinite(value)) {
      setResult({ tone: "danger", title: "Enter a temperature in °C." });
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const d = await api<{ alertIncident: { whatWentWrong: string } | null }>("/api/sensors", {
        method: "POST",
        headers: { "x-idempotency-key": idempotencyKey("sensor") },
        body: {
          sampleId: s.id,
          temperatureC: value,
          location: s.currentOrg?.name ?? "Cold Chain Monitor",
          isSimulated: true,
        },
      });
      setResult(
        d.alertIncident
          ? { tone: "danger", title: `Excursion recorded: ${d.alertIncident.whatWentWrong} One incident was created for this reading.` }
          : { tone: "success", title: `Simulated reading ${value}°C recorded within threshold` }
      );
    } catch (err) {
      setResult({ tone: "danger", title: describeError(err, "Sensor log failed").title });
    } finally {
      await reload();
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: metrics.space4 }}>
      <Panel>
        <PanelHeader
          title="Storage temperature"
          subtitle={hasBand ? `Safe range for this sample type: ${minC}°C to ${maxC}°C` : "No safe range configured for this sample type"}
          right={readings.some((r) => r.isSimulated) ? <StatusBadge label="SIMULATED" tone="warning" /> : undefined}
        />
        <View style={{ padding: metrics.space4, gap: metrics.space3 }}>
          {can("evidence:upload") ? (
            <View style={{ gap: metrics.space2, borderWidth: metrics.borderBar, borderColor: colors.inkRule, backgroundColor: colors.paper2, padding: metrics.space3 }}>
              <StatusBadge label="SIMULATED TELEMETRY" tone="warning" />
              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: metrics.space2 }}>
                <View style={{ flex: 1 }}>
                  <Field label="Simulated temperature (°C)" value={simTemp} onChangeText={setSimTemp} keyboardType="numbers-and-punctuation" />
                </View>
                <Button label={busy ? "Logging…" : "Log reading"} variant="secondary" loading={busy} onPress={() => void logReading()} />
              </View>
            </View>
          ) : null}
          {result ? <Notice tone={result.tone} title={result.title} /> : null}

          {readings.length === 0 ? (
            <Text style={{ ...sans(), fontSize: 13, color: colors.muted }}>No temperature readings logged for this sample yet.</Text>
          ) : (
            <>
              <TemperatureStrip readings={readings} minC={minC} maxC={maxC} />
              <Text style={{ ...sans(), fontSize: 12, color: colors.muted }}>
                {readings.length} readings. Latest {readings[0].temperatureC}°C. {outside} outside the safe range.
              </Text>
              {readings.slice(0, 8).map((r) => (
                <View key={r.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <Text style={{ ...mono(400), fontSize: 11, color: colors.muted }}>{new Date(r.recordedAt).toLocaleString()}</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Text style={{ ...mono(700), fontSize: 12, color: r.withinThreshold ? colors.ink : colors.dangerFg }}>{r.temperatureC}°C</Text>
                    <StatusBadge label={r.withinThreshold ? "OK" : "EXCURSION"} />
                  </View>
                </View>
              ))}
            </>
          )}
        </View>
      </Panel>

      <Panel>
        <PanelHeader title={`Custody events (${s.events.length})`} subtitle="Newest first, each linked to the previous by its hash" />
        {events.length === 0 ? (
          <EmptyState icon="time-outline" title="No events recorded" />
        ) : (
          events.map((e, i) => (
            <View key={e.id}>
              {i > 0 ? <Divider /> : null}
              <View style={{ paddingHorizontal: metrics.space4, paddingVertical: metrics.space3, gap: 3 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                  <Text style={{ ...mono(700), fontSize: 12, color: colors.ink, flexShrink: 1 }}>
                    #{e.sequenceNumber} {e.eventType}
                  </Text>
                  <Text style={{ ...mono(400), fontSize: 10, color: colors.muted }}>{new Date(e.timestamp).toLocaleString()}</Text>
                </View>
                {e.actorUser ? (
                  <Text style={{ ...sans(), fontSize: 12, color: colors.ink2 }}>
                    {e.actorUser.name} · {roleLabel(e.actorUser.role)}
                    {e.location ? ` · ${e.location}` : ""}
                  </Text>
                ) : null}
                <Text style={{ ...mono(400), fontSize: 10, color: colors.muted }} numberOfLines={1}>
                  Hash: {e.currentEventHash}
                </Text>
              </View>
            </View>
          ))
        )}
      </Panel>
    </View>
  );
}

/** Readings as dots against the shaded safe band, oldest on the left. */
function TemperatureStrip({
  readings,
  minC,
  maxC,
}: {
  readings: Twin["sample"]["sensorReadings"];
  minC: number | null;
  maxC: number | null;
}) {
  const { colors, mode } = useTheme();
  const rows = readings.slice(0, 25).reverse();
  const temps = rows.map((r) => r.temperatureC);
  const lo = Math.min(...temps, minC ?? Infinity) - 1;
  const hi = Math.max(...temps, maxC ?? -Infinity) + 1;
  const H = 90;
  const y = (t: number) => H - ((t - lo) / (hi - lo || 1)) * H;
  const series = mode === "night" ? "#00afaf" : "#007d9e";
  return (
    <View style={{ height: H, borderWidth: 1, borderColor: colors.rule, backgroundColor: colors.paper3 }}>
      {minC != null && maxC != null ? (
        <View
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: y(maxC),
            height: Math.max(2, y(minC) - y(maxC)),
            backgroundColor: colors.successBg,
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: colors.successBorder,
          }}
        />
      ) : null}
      <View style={{ flex: 1, flexDirection: "row", paddingHorizontal: 6 }}>
        {rows.map((r) => (
          <View key={r.id} style={{ flex: 1, alignItems: "center" }}>
            <View
              style={{
                position: "absolute",
                top: y(r.temperatureC) - 4,
                width: 8,
                height: 8,
                backgroundColor: r.withinThreshold ? series : colors.dangerBorder,
              }}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

function LineageTab({ twin }: { twin: Twin }) {
  const { colors } = useTheme();
  const router = useRouter();
  const s = twin.sample;
  const open = (code: string) => router.push(`/sample/${encodeURIComponent(code)}`);
  return (
    <Panel>
      <PanelHeader title="Sample lineage" subtitle="Parent-child divisions preserve independent custody histories" />
      {s.parentSample ? (
        <>
          <View style={{ paddingHorizontal: metrics.space4, paddingTop: metrics.space3 }}>
            <Caption>Parent sample</Caption>
          </View>
          <RowLink accessibilityLabel={`Open parent ${s.parentSample.sampleCode}`} onPress={() => open(s.parentSample!.sampleCode)}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <Text style={{ ...mono(700), fontSize: 13, color: colors.accent }}>{s.parentSample.sampleCode}</Text>
              <StatusBadge label={s.parentSample.currentStage} />
            </View>
          </RowLink>
          <Divider />
        </>
      ) : null}
      <View style={{ paddingHorizontal: metrics.space4, paddingTop: metrics.space3 }}>
        <Caption>Aliquots ({s.childLineageEdges.length})</Caption>
      </View>
      {s.childLineageEdges.length === 0 ? (
        <Text style={{ ...sans(), fontSize: 13, color: colors.muted, padding: metrics.space4 }}>
          {s.parentSample ? "No further aliquots from this sample." : "This sample has not been split into aliquots."} Splitting is done from the web Lineage Explorer.
        </Text>
      ) : (
        s.childLineageEdges.map((edge) => (
          <RowLink key={edge.id} accessibilityLabel={`Open aliquot ${edge.childSample.sampleCode}`} onPress={() => open(edge.childSample.sampleCode)}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <Text style={{ ...mono(700), fontSize: 13, color: colors.accent, flexShrink: 1 }} numberOfLines={1}>
                {edge.childSample.sampleCode}
              </Text>
              <StatusBadge label={edge.childSample.currentStage} />
            </View>
            <Caption>{edge.childSample.currentOrg?.code ?? "Unassigned"}</Caption>
          </RowLink>
        ))
      )}
    </Panel>
  );
}
