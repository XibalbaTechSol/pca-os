import { createTheme } from "@openuidev/react-ui/ThemeProvider";

/**
 * Personal Care Agency OS — GAIA-adapted OpenUI theme.
 *
 * Maps `@openuidev/react-ui`'s `--openui-*` tokens onto GAIA's dark-first,
 * flat, single-accent zinc design system (`DESIGN.md`):
 * - Base: #111111 / #18181b (zinc-900)
 * - Card surface: #27272a (zinc-800) — borderless tonal layering
 * - Single primary accent: #00bbff (Clinical Cyan)
 * - Semantic status tints: emerald / amber / red / blue
 */

export const CHART_PALETTE = [
  "#00bbff",
  "#34d399",
  "#60a5fa",
  "#f472b6",
  "#fb923c",
] as const;

export const PIE_PALETTE = [
  "#00bbff",
  "#34d399",
  "#60a5fa",
  "#a78bfa",
  "#f472b6",
] as const;

export const pcaOpenUITheme = createTheme({
  // ── Clinical Precision Slate Surfaces ───────────────────────────────────
  background: "#0e161f",
  foreground: "#15202b",
  popoverBackground: "#15202b",
  sunk: "#0e161f",
  sunkLight: "rgba(148,163,184,0.04)",
  sunkDeep: "rgba(148,163,184,0.10)",
  elevatedLight: "rgba(148,163,184,0.05)",
  elevated: "rgba(148,163,184,0.08)",
  elevatedStrong: "rgba(148,163,184,0.14)",
  elevatedIntense: "rgba(148,163,184,0.24)",
  overlay: "rgba(5,10,16,0.72)",

  // ── Text ────────────────────────────────────────────────────────────────
  textNeutralPrimary: "#e6edf3",
  textNeutralSecondary: "#94a3b8",
  textNeutralTertiary: "#64748b",
  textNeutralLink: "#38bdf8",
  textBrand: "#0ea5e9",
  textAccentPrimary: "#04131c",

  // ── Brand / Clinical Cyan ───────────────────────────────────────────────
  interactiveAccentDefault: "#0ea5e9",
  interactiveAccentHover: "#38bdf8",
  interactiveAccentPressed: "#0284c7",
  interactiveAccentDisabled: "rgba(14,165,233,0.4)",

  // ── Status ──────────────────────────────────────────────────────────────
  textSuccessPrimary: "#34d399",
  textAlertPrimary: "#fbbf24",
  textDangerPrimary: "#fb7185",
  textInfoPrimary: "#38bdf8",
  successBackground: "rgba(52,211,153,0.12)",
  alertBackground: "rgba(251,191,36,0.14)",
  dangerBackground: "rgba(251,113,133,0.12)",
  infoBackground: "rgba(56,189,248,0.12)",
  borderSuccessEmphasis: "#34d399",
  borderAlertEmphasis: "#fbbf24",
  borderDangerEmphasis: "#fb7185",
  borderInfoEmphasis: "#38bdf8",

  // ── Clinical Hairline Borders ───────────────────────────────────────────
  borderDefault: "rgba(148,163,184,0.14)",
  borderInteractive: "rgba(148,163,184,0.18)",
  borderInteractiveEmphasis: "rgba(148,163,184,0.28)",
  borderAccent: "rgba(14,165,233,0.25)",
  borderAccentEmphasis: "#0ea5e9",
  borderInteractiveSelected: "#0ea5e9",

  // ── Chat ────────────────────────────────────────────────────────────────
  chatUserResponseBg: "rgba(255,255,255,0.08)",
  chatUserResponseText: "#f4f4f5",

  // ── Typography ──────────────────────────────────────────────────────────
  fontBody: "var(--font-inter), Inter, sans-serif",
  fontHeading: "var(--font-inter), Inter, sans-serif",
  fontLabel: "var(--font-inter), Inter, sans-serif",
  fontNumbers: "var(--font-inter), Inter, sans-serif",
  fontCode: "var(--font-mono), ui-monospace, SFMono-Regular, Menlo, monospace",

  // ── Spacing (GAIA compact p-4 / gap-3) ──────────────────────────────────
  spaceM: "10px",
  spaceML: "12px",
  spaceL: "16px",
  spaceXl: "14px",
  space2xl: "28px",

  // ── Radius ──────────────────────────────────────────────────────────────
  radiusS: "8px",
  radiusM: "12px",
  radiusL: "12px",
  radiusXl: "14px",
  radius2xl: "16px",
  radius3xl: "20px",

  // ── Shadows — flat cards ────────────────────────────────────────────────
  shadow0: "none",
  shadowS: "none",
  shadowM: "none",
  shadowL: "none",
});
