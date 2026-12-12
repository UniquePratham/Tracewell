import React from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ThemeProvider, useTheme } from "../theme/ThemeProvider";
import { AuthProvider } from "../lib/auth";
import { FONT_FILES, mono } from "../theme/tokens";

function RootStack() {
  const { colors, mode } = useTheme();
  return (
    <>
      <StatusBar style={mode === "night" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.paper3 },
          headerTintColor: colors.ink,
          headerTitleStyle: { ...mono(700), fontSize: 15 },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: "minimal",
          contentStyle: { backgroundColor: colors.paper },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="login/index" options={{ headerShown: false }} />
        <Stack.Screen name="sample/[code]" options={{ title: "Digital Evidence Twin" }} />
        <Stack.Screen name="transfer/[id]" options={{ title: "Verify handover" }} />
        <Stack.Screen name="settings" options={{ title: "Settings" }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  // The website's faces. Until they load, show a blank paper screen rather
  // than flashing the platform font.
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        {fontsLoaded || fontError ? (
          <AuthProvider>
            <RootStack />
          </AuthProvider>
        ) : (
          <BlankPaper />
        )}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function BlankPaper() {
  const { colors } = useTheme();
  return <View style={{ flex: 1, backgroundColor: colors.paper }} />;
}
