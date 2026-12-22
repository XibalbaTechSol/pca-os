import type { AgencyTheme } from "@/store/agencyStore";

/** Settings → Font. Inter default: neutral, dense-UI legible, tabular figures.
 *  Mono/technical text (EDI, codes, IDs) intentionally stays monospace. */
export const FONT_OPTIONS = [
  { id: "inter", name: "Inter", note: "Default · clean, dense UI", stack: "'Inter', system-ui, sans-serif" },
  { id: "public-sans", name: "Public Sans", note: "USWDS · government forms feel", stack: "'Public Sans', system-ui, sans-serif" },
  { id: "source-sans", name: "Source Sans 3", note: "Warm, highly readable", stack: "'Source Sans 3', system-ui, sans-serif" },
  { id: "ibm-plex", name: "IBM Plex Sans", note: "Technical, clinical", stack: "'IBM Plex Sans', system-ui, sans-serif" },
  { id: "atkinson", name: "Atkinson Hyperlegible", note: "Maximum letter clarity", stack: "'Atkinson Hyperlegible', system-ui, sans-serif" },
] as const;
export type FontId = (typeof FONT_OPTIONS)[number]["id"];

export interface ThemeOption {
  id: AgencyTheme;
  label: string;
  note: string;
  canvas: string;
  surface: string;
  accent: string;
  ink: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: "clinical-dark",
    label: "Clinical Obsidian",
    note: "Default · dark surgical UI",
    canvas: "#0b0e12",
    surface: "#191c20",
    accent: "#7bd0ff",
    ink: "#e1e2e8",
  },
  {
    id: "clinical-light",
    label: "Daylight",
    note: "High-contrast light chart",
    canvas: "#f4f7fb",
    surface: "#ffffff",
    accent: "#0284c7",
    ink: "#0f172a",
  },
  {
    id: "clinical-mint",
    label: "Mint Scrubs",
    note: "Calm clinical green",
    canvas: "#f0f6f4",
    surface: "#ffffff",
    accent: "#0d9488",
    ink: "#0f2922",
  },
  {
    id: "clinical-warm",
    label: "Warm Chart",
    note: "Paper-warm, low glare",
    canvas: "#f7f4ef",
    surface: "#ffffff",
    accent: "#0369a1",
    ink: "#1c1917",
  },
];

/** "RN_SUPERVISOR" → "RN Supervisor" */
export function formatRole(role?: string | null): string {
  if (!role) return "Signed-in user";
  return role
    .toLowerCase()
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => (w === "rn" || w === "pcw" ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

export function initialsOf(name?: string | null): string {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "HH";
  // Skip clinical suffixes so "Rachel Vance, RN" → RV, not RR.
  const meaningful = parts.filter((p) => !/^(rn|bsn|pcw|md|np|do|dds|msn|lnc|admin|phd|llc|inc)\.?$/i.test(p.replace(/,$/, "")));
  const chosen = (meaningful.length ? meaningful : parts).slice(0, 2);
  return chosen.map((p) => p[0]?.toUpperCase() ?? "").join("");
}
