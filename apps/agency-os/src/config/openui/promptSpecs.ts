/**
 * Node-safe single source of truth for Personal Care Agency OS + GAIA OpenUI
 * custom component schemas.
 *
 * Imports ONLY `zod` (no React, no DOM, no `@/` aliases) so both the React
 * component library and `scripts/generate-prompts.ts` share the exact contract.
 */
import { z } from "zod";

// ---------------------------------------------------------------------------
// GAIA Core Utility Components (adapted from GAIA's promptSpecs.ts)
// ---------------------------------------------------------------------------

export const numberTickerSchema = z.object({
  value: z.number(),
  label: z.string().optional(),
  unit: z.string().optional(),
  prefix: z.string().optional(),
  trend: z.string().optional(),
  status: z.enum(["success", "warning", "error", "info", "neutral"]).optional(),
});

export const progressSchema = z.object({
  value: z.number(),
  max: z.number().optional(),
  label: z.string().optional(),
  showValue: z.boolean().optional(),
  color: z.enum(["primary", "success", "warning", "danger"]).optional(),
});

export const avatarSchema = z.object({
  name: z.string(),
  role: z.string().optional(),
  initials: z.string().optional(),
  status: z.enum(["online", "field", "offline", "alert"]).optional(),
});

export const copyableContentSchema = z.object({
  content: z.string(),
  label: z.string().optional(),
  mode: z.enum(["inline", "block"]).optional(),
});

export const kbdRowSchema = z.object({
  items: z.array(
    z.object({
      keys: z.array(z.string()),
      description: z.string(),
    }),
  ),
  title: z.string().optional(),
});

export const fileTreeSchema = z.object({
  items: z.array(
    z.object({
      path: z.string(),
      type: z.enum(["file", "dir", "item"]).optional(),
      size: z.string().optional(),
      description: z.string().optional(),
      status: z.enum(["verified", "pending", "expired", "neutral"]).optional(),
    }),
  ),
  title: z.string().optional(),
});

export const timelineItemSchema = z.object({
  time: z.string(),
  title: z.string(),
  description: z.string().optional(),
  actor: z.string().optional(),
  status: z.enum(["success", "warning", "error", "neutral"]).optional(),
});

export const timelineSchema = z.object({
  items: z.array(timelineItemSchema),
  title: z.string().optional(),
});

export const textDocumentSchema = z.object({
  title: z.string(),
  content: z.string(),
  subtitle: z.string().optional(),
  category: z.string().optional(),
});

export const mapMarkerSchema = z.object({
  lat: z.number(),
  lng: z.number(),
  label: z.string(),
  detail: z.string().optional(),
  status: z.enum(["active", "scheduled", "alert", "completed"]).optional(),
});

export const mapBlockSchema = z.object({
  title: z.string().optional(),
  region: z.string().optional(),
  markers: z.array(mapMarkerSchema),
});

// ---------------------------------------------------------------------------
// Personal Care Agency OS Clinical & Operational Components
// ---------------------------------------------------------------------------

export const evvShiftCardSchema = z.object({
  shiftId: z.string(),
  clientName: z.string(),
  caregiverName: z.string(),
  status: z.enum(["IN_PROGRESS", "COMPLETED", "PENDING", "EXCEPTION"]),
  clockIn: z.string().optional(),
  clockOut: z.string().optional(),
  sandataStatus: z.string().optional(),
  serviceCode: z.string().optional(),
  units: z.number().optional(),
  location: z.string().optional(),
});

export const complianceGaugeSchema = z.object({
  title: z.string(),
  score: z.number().min(0).max(100),
  subtitle: z.string().optional(),
  deficiencies: z.number().optional(),
  standard: z.string().optional(),
  actionLabel: z.string().optional(),
  actionCommand: z.string().optional(),
});

export const carePlanMatrixSchema = z.object({
  clientId: z.string(),
  clientName: z.string(),
  medicaidId: z.string().optional(),
  payer: z.string().optional(),
  authorizedHoursWeekly: z.number(),
  utilizedHoursWeekly: z.number(),
  rnSupervisionDue: z.string().optional(),
  pcstScore: z.number().optional(),
  adlTasks: z.array(z.string()),
  riskLevel: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
});

export const claimScrubCardSchema = z.object({
  claimId: z.string(),
  clientName: z.string(),
  payer: z.string(),
  amount: z.number(),
  units: z.number(),
  serviceCode: z.string(),
  status: z.enum(["DRAFT", "SCRUBBED_CLEAN", "SCRUB_FAILED", "SUBMITTED", "PAID", "DENIED"]),
  findings: z.array(z.string()).optional(),
});

export const pdfSignatureViewerSchema = z.object({
  documentId: z.string(),
  title: z.string(),
  formNumber: z.string(),
  clientName: z.string(),
  signerRole: z.string().optional(),
  pdfUrl: z.string(),
  status: z.enum(["PENDING", "SIGNED", "EXPIRED"]).optional(),
  signedBy: z.string().optional(),
  signedAt: z.string().optional(),
  attestationText: z.string().optional(),
});

export interface CustomComponentSpec {
  name: string;
  description: string;
  props: z.ZodObject<z.ZodRawShape>;
  group: "GAIA" | "AgencyOS";
}

export const PCA_COMPONENT_SPECS: CustomComponentSpec[] = [
  {
    name: "NumberTicker",
    description:
      "Animated KPI headline metric card with optional prefix, unit, trend pill, and semantic status tint.",
    props: numberTickerSchema,
    group: "GAIA",
  },
  {
    name: "Progress",
    description:
      "Flat zinc progress bar with optional label, percentage value, and semantic status color.",
    props: progressSchema,
    group: "GAIA",
  },
  {
    name: "Avatar",
    description: "Staff or client avatar badge with name, role, initials, and field status dot.",
    props: avatarSchema,
    group: "GAIA",
  },
  {
    name: "CopyableContent",
    description:
      "Copyable block or inline snippet for EDI 837P/271 payloads, Medicaid IDs, or fax numbers.",
    props: copyableContentSchema,
    group: "GAIA",
  },
  {
    name: "KbdRow",
    description: "Keyboard shortcut reference card for Agency OS command navigation.",
    props: kbdRowSchema,
    group: "GAIA",
  },
  {
    name: "FileTree",
    description:
      "Structured compliance binder or DHS form tree showing path, size, description, and verification status.",
    props: fileTreeSchema,
    group: "GAIA",
  },
  {
    name: "Timeline",
    description:
      "Chronological event feed for audit trails, EVV punches, referral stages, and RN supervisory visits.",
    props: timelineSchema,
    group: "GAIA",
  },
  {
    name: "TextDocument",
    description:
      "Editable rich-text document card for care plans, clinical notes, physician orders, and DQA memos.",
    props: textDocumentSchema,
    group: "GAIA",
  },
  {
    name: "MapBlock",
    description:
      "Interactive dispatch coordinate map showing active PCW/RN field visits and EVV geofence pins.",
    props: mapBlockSchema,
    group: "GAIA",
  },
  {
    name: "EVVShiftCard",
    description:
      "Live Electronic Visit Verification (EVV) shift card with clock-in/out times, Sandata sync status, and one-click Sync/Clock-Out actions.",
    props: evvShiftCardSchema,
    group: "AgencyOS",
  },
  {
    name: "ComplianceGauge",
    description:
      "Radial clinical compliance score gauge for Wisconsin DHS 105.17, EVV, or OIG/SAM survey readiness with deficiency count and action trigger.",
    props: complianceGaugeSchema,
    group: "AgencyOS",
  },
  {
    name: "CarePlanMatrix",
    description:
      "Client care plan authorization card showing PCST score, weekly authorized vs utilized hours, RN supervision due date, and ADL task pills.",
    props: carePlanMatrixSchema,
    group: "AgencyOS",
  },
  {
    name: "ClaimScrubCard",
    description:
      "837P Medicaid/MCO claim scrubber card showing billed amount, T1019 units, scrubber findings, and one-click Scrub/Submit triggers.",
    props: claimScrubCardSchema,
    group: "AgencyOS",
  },
  {
    name: "PdfSignatureViewer",
    description:
      "Interactive PDF document viewer with live drawable/typed e-signature pad, legal attestation, and cryptographic signature sealing for DHS forms (F-82009, F-11018, CMS-485, F-11049).",
    props: pdfSignatureViewerSchema,
    group: "AgencyOS",
  },
];
