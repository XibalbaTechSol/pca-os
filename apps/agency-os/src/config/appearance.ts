import type { AgencyTheme } from "@/store/agencyStore";

/** Settings → Font. Default uses Apple SF / Inter clinical stack.
 *  Mono/technical text (EDI, codes, IDs) stays monospace for precision. */
export const FONT_OPTIONS = [
  {
    id: "inter",
    name: "System / Inter",
    note: "Default · Apple-clean clinical UI",
    stack: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'Inter', system-ui, sans-serif",
  },
  { id: "public-sans", name: "Public Sans", note: "USWDS · civic & regulatory feel", stack: "'Public Sans', system-ui, sans-serif" },
  { id: "source-sans", name: "Source Sans 3", note: "Warm, highly readable", stack: "'Source Sans 3', system-ui, sans-serif" },
  { id: "ibm-plex", name: "IBM Plex Sans", note: "Technical, structured clinical", stack: "'IBM Plex Sans', system-ui, sans-serif" },
  { id: "atkinson", name: "Atkinson Hyperlegible", note: "Maximum character clarity", stack: "'Atkinson Hyperlegible', system-ui, sans-serif" },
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
    id: "clinical-light",
    label: "Clinical Light",
    note: "Default · crisp Apple daylight UI",
    canvas: "#f5f5f7",
    surface: "#ffffff",
    accent: "#0071e3",
    ink: "#1d1d1f",
  },
  {
    id: "clinical-dark",
    label: "Clinical Dark",
    note: "Obsidian low-glare dark mode",
    canvas: "#090b0f",
    surface: "#14171d",
    accent: "#2997ff",
    ink: "#f5f5f7",
  },
  {
    id: "clinical-mint",
    label: "Clinical Mint",
    note: "Calm sage-tinted daylight",
    canvas: "#f2f7f5",
    surface: "#ffffff",
    accent: "#0d9488",
    ink: "#102a24",
  },
  {
    id: "clinical-warm",
    label: "Warm Paper",
    note: "Soft low-glare chart paper",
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
  if (!parts.length) return "PC";
  const meaningful = parts.filter(
    (p) => !/^(rn|bsn|pcw|md|np|do|dds|msn|lnc|admin|phd|llc|inc)\.?$/i.test(p.replace(/,$/, "")),
  );
  const chosen = (meaningful.length ? meaningful : parts).slice(0, 2);
  return chosen.map((p) => p[0]?.toUpperCase() ?? "").join("");
}
