import React from "react";
import { Image } from "expo-image";
import { Text, View } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { metrics, mono } from "../theme/tokens";

/**
 * TRACEWELL brand mark: the animated lab logo (`assets/logo.gif`).
 *
 * The GIF is an 800x450 canvas with the artwork (graduated test tube + teal drop)
 * in the middle on a white background. Squashing that into a square tile shrinks
 * the mark to a sliver, so the GIF is scaled up and offset inside a clipped square
 * to frame the artwork — the same crop the web `TracewellMark` uses.
 *
 * `expo-image` decodes and plays animated GIFs on both platforms; React Native's
 * built-in `Image` does not animate them reliably inside Expo Go.
 */

/** Artwork bounds inside the 800x450 GIF canvas. */
const ART = { x: 340, y: 15, w: 225, h: 385 } as const;
const GIF_W = 800;
const GIF_H = 450;

/** Scale and offset that frame the artwork inside a `size` square. */
function artFrame(size: number) {
  const scale = (size * 1.06) / ART.h;
  const width = GIF_W * scale;
  const height = GIF_H * scale;
  return {
    width,
    height,
    left: size / 2 - (ART.x + ART.w / 2) * scale,
    top: size / 2 - (ART.y + ART.h / 2) * scale,
  };
}

export function TracewellMark({
  size = 32,
  tone,
  animated = true,
}: {
  size?: number;
  tone?: "ink" | "paper";
  /** Set false for tiny sizes where the GIF cost outweighs the motion. */
  animated?: boolean;
}) {
  const { mode } = useTheme();
  const resolved = tone ?? (mode === "night" ? "paper" : "ink");

  // The GIF is a light-background artwork, so it only suits the light theme.
  // On a dark surface the static inverse PNG keeps the mark legible.
  const useGif = animated && resolved === "ink";

  if (!useGif) {
    return (
      <Image
        source={
          resolved === "paper"
            ? require("../../assets/brand-mark-inverse.png")
            : require("../../assets/brand-mark.png")
        }
        style={{ width: size, height: size }}
        contentFit="contain"
        accessibilityIgnoresInvertColors
      />
    );
  }

  const frame = artFrame(size);
  return (
    <View
      style={{
        width: size,
        height: size,
        overflow: "hidden",
        borderRadius: metrics.radiusCard,
        backgroundColor: "#FFFFFF",
      }}
    >
      <Image
        source={require("../../assets/logo.gif")}
        style={{
          position: "absolute",
          width: frame.width,
          height: frame.height,
          left: frame.left,
          top: frame.top,
        }}
        contentFit="fill"
        autoplay
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}
export function TracewellLockup({
  size = 32,
  subtitle = "Digital Evidence Twin",
  tone,
  animated = true,
}: {
  size?: number;
  subtitle?: string | null;
  tone?: "ink" | "paper";
  animated?: boolean;
}) {
  const { colors, mode } = useTheme();
  const resolved = tone ?? (mode === "night" ? "paper" : "ink");
  const titleColor = resolved === "paper" ? colors.paper : colors.ink;
  const subtitleColor =
    resolved === "paper" ? colors.paper : colors.muted;

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: metrics.space2 }}>
      <TracewellMark size={size} tone={resolved} animated={animated} />
      <View style={{ minWidth: 0 }}>
        <Text
          style={{
            ...mono(800),
            fontSize: 14,
            letterSpacing: -0.3,
            color: titleColor,
          }}
        >
          TRACEWELL
        </Text>
        {subtitle ? (
          <Text
            style={{
              ...mono(400),
              fontSize: 10,
              color: subtitleColor,
              opacity: resolved === "paper" ? 0.75 : 1,
            }}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
