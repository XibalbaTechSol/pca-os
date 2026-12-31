import { createTheme } from "@openuidev/react-ui/ThemeProvider";

/**
 * PCA OS — Apple Clinical Light & Dark OpenUI Themes.
 */

export const CHART_PALETTE = [
  "#0071e3",
  "#0f766e",
  "#34c759",
  "#ff9f0a",
  "#5856d6",
] as const;

export const PIE_PALETTE = [
  "#0071e3",
  "#0f766e",
  "#5856d6",
  "#ff9f0a",
  "#34c759",
] as const;

export const pcaOpenUILightTheme = createTheme({
  background: "#f5f5f7",
  foreground: "#ffffff",
  popoverBackground: "#ffffff",
  sunk: "#f2f2f7",
  sunkLight: "rgba(15,23,42,0.03)",
  sunkDeep: "rgba(15,23,42,0.07)",
  elevatedLight: "rgba(15,23,42,0.03)",
  elevated: "rgba(15,23,42,0.05)",
  elevatedStrong: "rgba(15,23,42,0.09)",
  elevatedIntense: "rgba(15,23,42,0.14)",
  overlay: "rgba(15,23,42,0.32)",

  textNeutralPrimary: "#1d1d1f",
  textNeutralSecondary: "#515154",
  textNeutralTertiary: "#6e6e73",
  textNeutralLink: "#0071e3",
  textBrand: "#0071e3",
  textAccentPrimary: "#ffffff",

  interactiveAccentDefault: "#0071e3",
  interactiveAccentHover: "#0077ed",
  interactiveAccentPressed: "#0062c4",
  interactiveAccentDisabled: "rgba(0,113,227,0.35)",

  textSuccessPrimary: "#15803d",
  textAlertPrimary: "#b45309",
  textDangerPrimary: "#c81e1e",
  textInfoPrimary: "#0071e3",
  successBackground: "rgba(21,128,61,0.1)",
  alertBackground: "rgba(180,83,9,0.1)",
  dangerBackground: "rgba(220,38,38,0.1)",
  infoBackground: "rgba(0,113,227,0.1)",
  borderSuccessEmphasis: "#15803d",
  borderAlertEmphasis: "#b45309",
  borderDangerEmphasis: "#c81e1e",
  borderInfoEmphasis: "#0071e3",

  borderDefault: "rgba(15,23,42,0.09)",
  borderInteractive: "rgba(15,23,42,0.14)",
  borderInteractiveEmphasis: "rgba(15,23,42,0.24)",
  borderAccent: "rgba(0,113,227,0.28)",
  borderAccentEmphasis: "#0071e3",
  borderInteractiveSelected: "#0071e3",

  chatUserResponseBg: "#0071e3",
  chatUserResponseText: "#ffffff",

  fontBody: "var(--font-inter), Inter, system-ui, sans-serif",
  fontHeading: "var(--font-inter), Inter, system-ui, sans-serif",
  fontLabel: "var(--font-inter), Inter, system-ui, sans-serif",
  fontNumbers: "var(--font-inter), Inter, system-ui, sans-serif",
  fontCode: "var(--font-mono), ui-monospace, SFMono-Regular, Menlo, monospace",

  spaceM: "10px",
  spaceML: "12px",
  spaceL: "16px",
  spaceXl: "14px",
  space2xl: "28px",

  radiusS: "10px",
  radiusM: "12px",
  radiusL: "14px",
  radiusXl: "16px",
  radius2xl: "18px",
  radius3xl: "22px",

  shadow0: "none",
  shadowS: "0 1px 2px rgba(15,23,42,0.04)",
  shadowM: "0 4px 14px rgba(15,23,42,0.06)",
  shadowL: "0 12px 32px rgba(15,23,42,0.1)",
});

export const pcaOpenUIDarkTheme = createTheme({
  background: "#090b0f",
  foreground: "#14171d",
  popoverBackground: "#1c2028",
  sunk: "#0e1116",
  sunkLight: "rgba(255,255,255,0.04)",
  sunkDeep: "rgba(255,255,255,0.08)",
  elevatedLight: "rgba(255,255,255,0.05)",
  elevated: "rgba(255,255,255,0.08)",
  elevatedStrong: "rgba(255,255,255,0.12)",
  elevatedIntense: "rgba(255,255,255,0.2)",
  overlay: "rgba(0,0,0,0.62)",

  textNeutralPrimary: "#f5f5f7",
  textNeutralSecondary: "#a1a1a6",
  textNeutralTertiary: "#8e8e93",
  textNeutralLink: "#2997ff",
  textBrand: "#2997ff",
  textAccentPrimary: "#ffffff",

  interactiveAccentDefault: "#2997ff",
  interactiveAccentHover: "#47a6ff",
  interactiveAccentPressed: "#147ce5",
  interactiveAccentDisabled: "rgba(41,151,255,0.35)",

  textSuccessPrimary: "#30d158",
  textAlertPrimary: "#ff9f0a",
  textDangerPrimary: "#ff453a",
  textInfoPrimary: "#2997ff",
  successBackground: "rgba(48,209,88,0.14)",
  alertBackground: "rgba(255,159,10,0.14)",
  dangerBackground: "rgba(255,69,58,0.14)",
  infoBackground: "rgba(41,151,255,0.14)",
  borderSuccessEmphasis: "#30d158",
  borderAlertEmphasis: "#ff9f0a",
  borderDangerEmphasis: "#ff453a",
  borderInfoEmphasis: "#2997ff",

  borderDefault: "rgba(255,255,255,0.09)",
  borderInteractive: "rgba(255,255,255,0.14)",
  borderInteractiveEmphasis: "rgba(255,255,255,0.24)",
  borderAccent: "rgba(41,151,255,0.3)",
  borderAccentEmphasis: "#2997ff",
  borderInteractiveSelected: "#2997ff",

  chatUserResponseBg: "#2997ff",
  chatUserResponseText: "#ffffff",

  fontBody: "var(--font-inter), Inter, system-ui, sans-serif",
  fontHeading: "var(--font-inter), Inter, system-ui, sans-serif",
  fontLabel: "var(--font-inter), Inter, system-ui, sans-serif",
  fontNumbers: "var(--font-inter), Inter, system-ui, sans-serif",
  fontCode: "var(--font-mono), ui-monospace, SFMono-Regular, Menlo, monospace",

  spaceM: "10px",
  spaceML: "12px",
  spaceL: "16px",
  spaceXl: "14px",
  space2xl: "28px",

  radiusS: "10px",
  radiusM: "12px",
  radiusL: "14px",
  radiusXl: "16px",
  radius2xl: "18px",
  radius3xl: "22px",

  shadow0: "none",
  shadowS: "0 1px 2px rgba(0,0,0,0.35)",
  shadowM: "0 6px 20px rgba(0,0,0,0.45)",
  shadowL: "0 16px 40px rgba(0,0,0,0.6)",
});

export const pcaOpenUITheme = pcaOpenUIDarkTheme;
