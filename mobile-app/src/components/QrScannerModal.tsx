import React, { useEffect, useRef } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "./ui";
import { metrics, mono, sans } from "../theme/tokens";

/**
 * Full-screen camera that returns the first QR it reads. Used inside forms,
 * such as the receiving scan in a handover, where leaving the screen would
 * lose what the operator has typed.
 */
export function QrScannerModal({
  visible,
  title,
  onClose,
  onScanned,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  onScanned: (data: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  // The camera reports the same code many times a second; take the first.
  const done = useRef(false);

  useEffect(() => {
    if (visible) done.current = false;
    if (visible && permission && !permission.granted && permission.canAskAgain) {
      void requestPermission();
    }
  }, [visible, permission, requestPermission]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        {permission?.granted ? (
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={({ data }) => {
              if (!data || done.current) return;
              done.current = true;
              onScanned(data);
            }}
          />
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 }}>
            <Ionicons name="camera-outline" size={40} color="#8F9B9C" />
            <Text style={{ ...sans(), fontSize: 14, color: "#EEF3F3", textAlign: "center", lineHeight: 20 }}>
              {permission?.canAskAgain === false
                ? "Camera access is blocked. Enable it in system settings, or type the code instead."
                : "Allow camera access to scan the label."}
            </Text>
            {permission?.canAskAgain !== false ? (
              <Button label="Allow camera" variant="secondary" icon="camera-outline" onPress={() => void requestPermission()} />
            ) : null}
          </View>
        )}

        {permission?.granted ? (
          <View
            pointerEvents="none"
            style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignItems: "center", justifyContent: "center" }}
          >
            <View style={{ width: 240, height: 240, borderWidth: 2, borderColor: "#16BBBC" }} />
          </View>
        ) : null}

        <View
          style={{
            position: "absolute",
            top: insets.top + metrics.space2,
            left: metrics.space3,
            right: metrics.space3,
            flexDirection: "row",
            alignItems: "center",
            gap: metrics.space2,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close scanner"
            onPress={onClose}
            style={{
              width: metrics.touch,
              height: metrics.touch,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "rgba(0,0,0,0.55)",
            }}
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </Pressable>
          <Text style={{ ...mono(700), fontSize: 13, color: "#FFFFFF", flex: 1 }}>{title}</Text>
        </View>
      </View>
    </Modal>
  );
}
