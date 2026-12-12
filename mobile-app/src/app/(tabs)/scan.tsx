import React, { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Dimensions, Image, Pressable, Text, View } from "react-native";
import { CameraView, scanFromURLAsync, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { hasAny } from "../../lib/rbac";
import { useTheme } from "../../theme/ThemeProvider";
import { Button, Field, StatusBadge } from "../../components/ui";
import { metrics, mono, sans } from "../../theme/tokens";

interface Resolved {
  kind: "SAMPLE" | "TRANSFER";
  sample?: {
    sampleCode: string;
    category: string;
    currentStage: string;
    verificationStatus: string;
    sealIntact: boolean;
    currentOrg?: { code: string; name: string } | null;
  };
  transfer?: {
    id: string;
    transferRef: string;
    status: string;
    expectedSampleCode?: string;
    fromOrg: { code: string };
    toOrg: { code: string };
    sample?: { sampleCode: string; currentStage: string } | null;
  };
}

type SheetMode = "actions" | "manual" | "result";

/**
 * Scan QR: the web's header scanner. Reads a label by camera or from an image
 * and opens the matching sample or transfer, through the same
 * `/api/qr/resolve` endpoint the web uses.
 */
export default function ScanScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();

  const [mode, setMode] = useState<SheetMode>("actions");
  const [manual, setManual] = useState("");
  const [result, setResult] = useState<Resolved | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [torch, setTorch] = useState(false);
  const [pickedImage, setPickedImage] = useState<string | null>(null);
  const [focused, setFocused] = useState(true);
  // The camera fires many reads a second; a ref blocks repeats before the
  // `busy` state has re-rendered.
  const lock = useRef(false);

  // Only run the camera while this tab is on screen.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        setFocused(false);
        setTorch(false);
      };
    }, [])
  );

  const sheetHeight = useRef(new Animated.Value(0)).current;
  const [sheetTarget, setSheetTarget] = useState(0);
  const windowHeight = Dimensions.get("window").height;
  const compactHeight = 200 + insets.bottom;
  const tallHeight = Math.min(windowHeight * 0.62, 520) + insets.bottom;

  useEffect(() => {
    const target = mode === "actions" ? compactHeight : tallHeight;
    setSheetTarget(target);
    Animated.spring(sheetHeight, {
      toValue: target,
      useNativeDriver: false,
      damping: 22,
      stiffness: 180,
      mass: 0.9,
    }).start();
  }, [mode, compactHeight, tallHeight, sheetHeight]);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) {
      void requestPermission();
    }
  }, [permission, requestPermission]);

  const resolve = useCallback(async (raw: string) => {
    const code = raw.trim();
    if (!code || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const d = await api<Resolved>(`/api/qr/resolve?code=${encodeURIComponent(code)}`);
      setResult(d);
      setMode("result");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resolve that code");
      setManual(code);
      setMode("manual");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }, []);

  const pickImage = useCallback(async () => {
    setError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError("Photo library access is needed to read a QR from an image.");
      setMode("manual");
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
    if (picked.canceled || !picked.assets[0]) return;
    const uri = picked.assets[0].uri;
    setPickedImage(uri);
    try {
      const found = await scanFromURLAsync(uri, ["qr"]);
      if (found[0]?.data) {
        await resolve(found[0].data);
        return;
      }
      setError("No QR code was found in that image. Try a sharper photo, or enter the code.");
    } catch {
      setError("This image could not be read. Enter the code printed under the QR instead.");
    }
    setMode("manual");
  }, [resolve]);

  const reset = () => {
    setResult(null);
    setManual("");
    setPickedImage(null);
    setError(null);
    setMode("actions");
  };

  const cameraReady = permission?.granted === true;
  const canHandle = hasAny(user?.role, ["transfer:pickup", "transfer:receive"]);

  const sheetTitle = { ...mono(800), fontSize: 15, color: colors.ink } as const;

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      {cameraReady && focused ? (
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={
            mode === "actions" && !busy
              ? ({ data }) => {
                  if (data) void resolve(data);
                }
              : undefined
          }
        />
      ) : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: metrics.space3, padding: metrics.space6, paddingBottom: sheetTarget }}>
          <Ionicons name="camera-outline" size={40} color="#8F9B9C" />
          <Text style={{ ...sans(), fontSize: 14, color: "#EEF3F3", textAlign: "center", lineHeight: 20 }}>
            {!cameraReady
              ? permission?.canAskAgain === false
                ? "Camera access is blocked. Enable it in system settings, or enter the code below."
                : "Allow camera access to scan a sample QR."
              : "Camera paused."}
          </Text>
          {!cameraReady && permission?.canAskAgain !== false ? (
            <Button label="Allow camera" variant="secondary" icon="camera-outline" onPress={() => void requestPermission()} />
          ) : null}
        </View>
      )}

      {cameraReady ? (
        <>
          <View
            pointerEvents="none"
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: sheetTarget, alignItems: "center", justifyContent: "center" }}
          >
            <View style={{ width: 232, height: 232 }}>
              {/* Corner brackets, in the lab teal accent. */}
              {[
                { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3 },
                { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3 },
                { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3 },
                { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3 },
              ].map((corner, i) => (
                <View key={i} style={{ position: "absolute", width: 36, height: 36, borderColor: "#16BBBC", ...corner }} />
              ))}
            </View>
            <Text style={{ marginTop: metrics.space4, ...mono(500), fontSize: 12, color: "rgba(255,255,255,0.92)", textAlign: "center", paddingHorizontal: metrics.space6 }}>
              {busy ? "Resolving…" : "Point at a sample or transfer QR"}
            </Text>
          </View>

          <View style={{ position: "absolute", top: insets.top + metrics.space3, left: metrics.space4, right: metrics.space4, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ ...mono(800), fontSize: 16, color: "#FFFFFF" }}>Scan QR</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={torch ? "Turn torch off" : "Turn torch on"}
              onPress={() => setTorch((t) => !t)}
              style={{ width: metrics.touch, height: metrics.touch, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.45)" }}
            >
              <Ionicons name={torch ? "flashlight" : "flashlight-outline"} size={20} color="#FFFFFF" />
            </Pressable>
          </View>
        </>
      ) : null}

      <Animated.View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: sheetHeight,
          backgroundColor: colors.paper3,
          borderTopWidth: metrics.borderBar,
          borderTopColor: colors.inkRule,
          paddingBottom: insets.bottom + metrics.space3,
        }}
      >
        <View style={{ alignItems: "center", paddingTop: metrics.space2 }}>
          <View style={{ width: 40, height: 4, backgroundColor: colors.rule }} />
        </View>

        {mode === "actions" ? (
          <View style={{ padding: metrics.space4, gap: metrics.space3 }}>
            <Text style={sheetTitle}>Scan or enter QR token</Text>
            {[
              { label: "Enter a code", icon: "keypad-outline" as const, onPress: () => setMode("manual") },
              { label: "Read a QR from an image", icon: "image-outline" as const, onPress: () => void pickImage() },
            ].map((a) => (
              <Pressable
                key={a.label}
                accessibilityRole="button"
                onPress={a.onPress}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: metrics.space3,
                  minHeight: metrics.touch + 4,
                  paddingHorizontal: metrics.space3,
                  borderWidth: metrics.borderBar,
                  borderColor: colors.inkRule,
                  backgroundColor: pressed ? colors.paper2 : colors.paper3,
                })}
              >
                <Ionicons name={a.icon} size={18} color={colors.accent} />
                <Text style={{ ...mono(700), fontSize: 13, color: colors.ink, flex: 1 }}>{a.label}</Text>
                <Ionicons name="chevron-forward" size={16} color={colors.muted} />
              </Pressable>
            ))}
          </View>
        ) : null}

        {mode === "manual" ? (
          <View style={{ padding: metrics.space4, gap: metrics.space3 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={sheetTitle}>Enter a code</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Back to camera" onPress={reset} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.muted} />
              </Pressable>
            </View>

            {pickedImage ? (
              <Image source={{ uri: pickedImage }} style={{ width: "100%", height: 72, borderWidth: 1, borderColor: colors.rule }} resizeMode="cover" />
            ) : null}

            <Field
              label="Sample or transfer code"
              value={manual}
              onChangeText={setManual}
              placeholder="TW-001 or twq_…"
              returnKeyType="go"
              onSubmitEditing={() => void resolve(manual)}
              error={error}
            />

            <Button
              label={busy ? "Resolving…" : "Resolve code"}
              icon="search-outline"
              onPress={() => void resolve(manual)}
              loading={busy}
              disabled={!manual.trim()}
            />
          </View>
        ) : null}

        {mode === "result" && result ? (
          <View style={{ padding: metrics.space4, gap: metrics.space3 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={sheetTitle}>{result.kind === "SAMPLE" ? "Resolved sample" : "Resolved transfer"}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Scan another" onPress={reset} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.muted} />
              </Pressable>
            </View>

            {result.kind === "SAMPLE" && result.sample ? (
              <>
                <Text style={{ ...mono(800), fontSize: 20, color: colors.ink }} selectable>{result.sample.sampleCode}</Text>
                <Text style={{ ...sans(), fontSize: 13, color: colors.muted }}>
                  Held by {result.sample.currentOrg?.code ?? "unassigned"}
                </Text>
                <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                  <StatusBadge label={result.sample.currentStage} />
                  <StatusBadge label={result.sample.verificationStatus} />
                  {!result.sample.sealIntact ? <StatusBadge label="SEAL BROKEN" tone="danger" /> : null}
                </View>
                <Button
                  label="Open Digital Evidence Twin"
                  icon="arrow-forward-outline"
                  onPress={() => router.push(`/sample/${encodeURIComponent(result.sample!.sampleCode)}`)}
                />
              </>
            ) : result.transfer ? (
              <>
                <Text style={{ ...mono(800), fontSize: 20, color: colors.ink }} selectable>{result.transfer.transferRef}</Text>
                <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                  <StatusBadge label={result.transfer.status} />
                  <Text style={{ ...mono(500), fontSize: 12, color: colors.ink2 }}>
                    {result.transfer.fromOrg.code} to {result.transfer.toOrg.code}
                  </Text>
                </View>
                <Text style={{ ...sans(), fontSize: 13, color: colors.muted }}>
                  Expected sample: {result.transfer.expectedSampleCode ?? result.transfer.sample?.sampleCode ?? "hidden"}
                </Text>
                {canHandle ? (
                  <Button
                    label={result.transfer.status === "PENDING" ? "Verify handover" : "Open handover"}
                    icon="arrow-forward-outline"
                    onPress={() => router.push(`/transfer/${encodeURIComponent(result.transfer!.id)}`)}
                  />
                ) : result.transfer.sample ? (
                  <Button
                    label="Open sample"
                    variant="secondary"
                    icon="flask-outline"
                    onPress={() => router.push(`/sample/${encodeURIComponent(result.transfer!.sample!.sampleCode)}`)}
                  />
                ) : null}
              </>
            ) : null}
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}
