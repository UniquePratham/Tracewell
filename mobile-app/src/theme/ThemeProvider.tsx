import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import * as SecureStore from "expo-secure-store";
import { palettes, type Palette, type ThemeMode } from "./tokens";

const STORAGE_KEY = "tracewell.theme";

interface ThemeContextValue {
  mode: ThemeMode;
  colors: Palette;
  toggle: () => void;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>(
    system === "dark" ? "night" : "platform"
  );

  // Restore the saved choice once, after mount.
  useEffect(() => {
    let cancelled = false;
    SecureStore.getItemAsync(STORAGE_KEY)
      .then((saved) => {
        if (cancelled) return;
        if (saved === "night" || saved === "platform") setModeState(saved);
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      colors: palettes[mode],
      setMode: (next) => {
        setModeState(next);
        void SecureStore.setItemAsync(STORAGE_KEY, next).catch(() => null);
      },
      toggle: () => {
        const next: ThemeMode = mode === "night" ? "platform" : "night";
        setModeState(next);
        void SecureStore.setItemAsync(STORAGE_KEY, next).catch(() => null);
      },
    }),
    [mode]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
