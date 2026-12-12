import React, { useEffect, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme/ThemeProvider";
import { metrics } from "../theme/tokens";

/**
 * A screen that keeps its inputs reachable while the on-screen keyboard is open.
 *
 * The bug this fixes: a plain `ScrollView` does not move when the keyboard
 * appears, so a field near the bottom of the form ends up underneath it and
 * cannot be tapped or read.
 *
 * `automaticallyAdjustKeyboardInsets` is iOS-only, and on Android the app runs
 * edge-to-edge (`edgeToEdgeEnabled` in gradle.properties), where the window no
 * longer resizes for the IME — so `adjustResize` alone leaves the field covered.
 * The reliable fix is to measure the keyboard and add its height to the scroll
 * content, which lets the focused field scroll clear of it on both platforms.
 */
export function KeyboardAwareScreen({
  children,
  contentContainerStyle,
  style,
}: {
  children: React.ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    // `keyboardDidShow` reports the height above the bottom inset on Android and
    // the full height on iOS, so subtract the inset to avoid double padding.
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      setKeyboardHeight(Math.max(0, e.endCoordinates.height - insets.bottom));
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [insets.bottom]);

  return (
    <KeyboardAvoidingView
      style={[{ flex: 1, backgroundColor: colors.paper }, style]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 64 : 0}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          {
            flexGrow: 1,
            padding: metrics.space4,
            paddingBottom: insets.bottom + metrics.space8 + keyboardHeight,
          },
          contentContainerStyle,
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
