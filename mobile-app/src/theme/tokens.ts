/**
 * TRACEWELL mobile theme — Laboratory.
 *
 * These are the website's Laboratory tokens (clinical cool white with lab teal in
 * light mode, deep slate with bright teal in dark), converted from oklch to sRGB
 * hex with the CSS Color 4 conversion so the app matches the web build exactly.
 * Keep this file in sync with `src/app/tokens.css` in the web repo.
 */

/** Matches the web toggle: light (default) and dark ("night" in the web CSS). */
export type ThemeMode = "platform" | "night";

export interface Palette {
  paper: string;
  paper2: string;
  paper3: string;
  ink: string;
  ink2: string;
  muted: string;
  rule: string;
  inkRule: string;
  accent: string;
  accentHover: string;
  accent2: string;
  accentInk: string;
  focus: string;
  /** Navigation rail and plates. The rail is light in both themes. */
  railBg: string;
  railFg: string;
  railMuted: string;
  railHover: string;
  railBorder: string;
  railCard: string;
  railActiveBg: string;
  railActiveFg: string;
  plateBg: string;
  plateFg: string;
  plateFigure: string;
  infoBg: string;
  infoBorder: string;
  infoFg: string;
  successBg: string;
  successBorder: string;
  successFg: string;
  warningBg: string;
  warningBorder: string;
  warningFg: string;
  dangerBg: string;
  dangerBorder: string;
  dangerFg: string;
}

export const platform: Palette = {
  paper: "#EFF5F5",
  paper2: "#DFE8E9",
  paper3: "#FBFEFE",
  ink: "#0B181C",
  ink2: "#2A383D",
  muted: "#4C5B5F",
  rule: "#BFCACA",
  inkRule: "#324044",
  accent: "#00686E",
  accentHover: "#00565D",
  accent2: "#F4B522",
  accentInk: "#FBFEFE",
  focus: "#00686E",
  railBg: "#FBFEFE",
  railFg: "#0B181C",
  railMuted: "#4C5B5F",
  railHover: "#DFE8E9",
  railBorder: "#BFCACA",
  railCard: "#EFF5F5",
  railActiveBg: "#00686E",
  railActiveFg: "#FBFEFE",
  plateBg: "#DFE8E9",
  plateFg: "#0B181C",
  plateFigure: "#00686E",
  infoBg: "#DEEDFF",
  infoBorder: "#6C98E2",
  infoFg: "#0B3382",
  successBg: "#D7F4E0",
  successBorder: "#3FA66B",
  successFg: "#004818",
  warningBg: "#FFE8BE",
  warningBorder: "#C38E01",
  warningFg: "#552D00",
  dangerBg: "#FFDFDA",
  dangerBorder: "#DE4E4B",
  dangerFg: "#860006",
};

export const night: Palette = {
  paper: "#070F11",
  paper2: "#101A1D",
  paper3: "#0C1618",
  ink: "#EEF3F3",
  ink2: "#C8CFD0",
  muted: "#8F9B9C",
  rule: "#2A3538",
  inkRule: "#4E5A5E",
  accent: "#16BBBC",
  accentHover: "#3BCFCF",
  accent2: "#F4B522",
  accentInk: "#050D0F",
  focus: "#3BCFCF",
  railBg: "#03080A",
  railFg: "#EEF3F3",
  railMuted: "#8F9B9C",
  railHover: "#101A1D",
  railBorder: "#2A3538",
  railCard: "#101A1D",
  railActiveBg: "#16BBBC",
  railActiveFg: "#050D0F",
  plateBg: "#101A1D",
  plateFg: "#EEF3F3",
  plateFigure: "#16BBBC",
  infoBg: "#111F37",
  infoBorder: "#3566B8",
  infoFg: "#B0CFFF",
  successBg: "#072614",
  successBorder: "#007840",
  successFg: "#9EE0B4",
  warningBg: "#322000",
  warningBorder: "#A36F00",
  warningFg: "#F9D28A",
  dangerBg: "#3D110F",
  dangerBorder: "#BD3838",
  dangerFg: "#FFB8B0",
};

export const palettes: Record<ThemeMode, Palette> = { platform, night };

/**
 * Geometry, matching the web tokens: square panels (`--radius-card: 0`), 2px
 * ink borders, pill badges.
 */
export const metrics = {
  borderBar: 2,
  borderHair: 1,
  radiusCard: 0,
  radiusControl: 0,
  radiusPill: 999,
  space1: 4,
  space2: 8,
  space3: 12,
  space4: 16,
  space5: 20,
  space6: 24,
  space8: 32,
  /** Minimum touch target. */
  touch: 44,
} as const;

/**
 * Type faces, matching the web: Chivo Mono for display and body text
 * (`--font-display`, `--font-body`) and IBM Plex Sans for long prose
 * (`--font-sans`). Android cannot synthesise weights for a custom font, so each
 * weight is its own family; use `mono(700)` rather than `fontWeight`.
 */
export const FONT_FILES = {
  ChivoMono_400Regular: require("@expo-google-fonts/chivo-mono/400Regular/ChivoMono_400Regular.ttf"),
  ChivoMono_500Medium: require("@expo-google-fonts/chivo-mono/500Medium/ChivoMono_500Medium.ttf"),
  ChivoMono_700Bold: require("@expo-google-fonts/chivo-mono/700Bold/ChivoMono_700Bold.ttf"),
  ChivoMono_800ExtraBold: require("@expo-google-fonts/chivo-mono/800ExtraBold/ChivoMono_800ExtraBold.ttf"),
  IBMPlexSans_400Regular: require("@expo-google-fonts/ibm-plex-sans/400Regular/IBMPlexSans_400Regular.ttf"),
  IBMPlexSans_600SemiBold: require("@expo-google-fonts/ibm-plex-sans/600SemiBold/IBMPlexSans_600SemiBold.ttf"),
} as const;

type MonoWeight = 400 | 500 | 700 | 800;
const MONO: Record<MonoWeight, keyof typeof FONT_FILES> = {
  400: "ChivoMono_400Regular",
  500: "ChivoMono_500Medium",
  700: "ChivoMono_700Bold",
  800: "ChivoMono_800ExtraBold",
};

/** Chivo Mono at a weight. Spread into a Text style. */
export function mono(weight: MonoWeight = 400) {
  return { fontFamily: MONO[weight] } as const;
}

/** IBM Plex Sans, for multi-line explanations. */
export function sans(weight: 400 | 600 = 400) {
  return {
    fontFamily: weight === 600 ? "IBMPlexSans_600SemiBold" : "IBMPlexSans_400Regular",
  } as const;
}

export const type = {
  display: 30,
  title: 20,
  heading: 16,
  body: 14,
  small: 12,
  micro: 10,
} as const;

export type Tone = "neutral" | "info" | "success" | "warning" | "danger";

export function toneColors(p: Palette, tone: Tone) {
  switch (tone) {
    case "info":
      return { bg: p.infoBg, border: p.infoBorder, fg: p.infoFg };
    case "success":
      return { bg: p.successBg, border: p.successBorder, fg: p.successFg };
    case "warning":
      return { bg: p.warningBg, border: p.warningBorder, fg: p.warningFg };
    case "danger":
      return { bg: p.dangerBg, border: p.dangerBorder, fg: p.dangerFg };
    default:
      return { bg: p.paper2, border: p.rule, fg: p.ink2 };
  }
}

/** Mirrors `toneForStatus` in the web primitives. */
export function toneForStatus(status: string): Tone {
  const s = status.toUpperCase();
  if (
    [
      "VERIFIED",
      "ACCEPTED",
      "ACTIVE",
      "APPROVED",
      "COMMITTED",
      "REGISTERED",
      "COMPLETED",
      "RESOLVED",
      "OK",
      "TRUE",
      "VALID",
      "VALID_AT_TIME",
      "CONFIRMED",
    ].includes(s)
  ) {
    return "success";
  }
  if (
    [
      "PENDING",
      "PENDING_SETHU",
      "QUEUED",
      "REQUESTED",
      "SUSPENDED",
      "IN_REVIEW",
      "IN_TRANSIT",
      "DISPATCHED",
      "RATE_LIMITED",
      "DEGRADED",
      "CHECKING",
      "SUBMITTED",
    ].includes(s)
  ) {
    return "warning";
  }
  if (
    [
      "REVOKED",
      "REJECTED",
      "DISPUTED",
      "EXPIRED",
      "FAILED",
      "CRITICAL",
      "HIGH",
      "OPEN",
      "KEY_PAUSED",
      "UNREACHABLE",
      "DEAD_LETTER",
      "BROKEN",
      "EXCURSION",
      "INVALID",
    ].includes(s)
  ) {
    return "danger";
  }
  if (
    [
      "PROCESSING",
      "TESTED",
      "RESULT_PUBLISHED",
      "SEALED",
      "COLLECTED",
      "RECEIVED",
    ].includes(s)
  ) {
    return "info";
  }
  return "neutral";
}
