import { createLibrary } from "@openuidev/react-lang";
import {
  openuiComponentGroups,
  openuiLibrary,
} from "@openuidev/react-ui/genui-lib";
import {
  carePlanMatrixDef,
  claimScrubCardDef,
  complianceGaugeDef,
  evvShiftCardDef,
  pdfSignatureViewerDef,
} from "./components/agency";
import { chartDefs } from "./components/charts";
import {
  avatarDef,
  copyableContentDef,
  fileTreeDef,
  kbdRowDef,
  mapBlockDef,
  numberTickerDef,
  progressDef,
  textDocumentDef,
  timelineDef,
} from "./components/gaia";
import "./openui.css";

/**
 * Merged OpenUI library for Personal Care Agency OS.
 * Follows GAIA's exact architecture:
 * - Adopts `@openuidev/react-ui`'s `openuiLibrary` (70+ official GenUI components)
 * - Overrides charts with dark-theme palette-aware wrappers (`chartDefs`)
 * - Extends with GAIA utility components + Personal Care Agency OS clinical/operational components
 * - Prompt vocabulary is generated from the exact same spec set (`scripts/generate-prompts.ts`)
 */
const customComponents = [
  // GAIA utility components
  numberTickerDef,
  progressDef,
  avatarDef,
  copyableContentDef,
  kbdRowDef,
  fileTreeDef,
  timelineDef,
  textDocumentDef,
  mapBlockDef,
  // Personal Care Agency OS domain components
  evvShiftCardDef,
  complianceGaugeDef,
  carePlanMatrixDef,
  claimScrubCardDef,
  pdfSignatureViewerDef,
  // GAIA dark-themed chart overrides
  ...chartDefs,
];

const customNames = new Set(customComponents.map((c) => c.name));

const reactUiComponents = Object.values(openuiLibrary.components).filter(
  (c) => !customNames.has(c.name),
);

const customGroups = [
  {
    name: "GAIA",
    components: [
      "NumberTicker",
      "Progress",
      "Avatar",
      "CopyableContent",
      "KbdRow",
      "FileTree",
      "Timeline",
      "TextDocument",
      "MapBlock",
    ],
    notes: [
      "NumberTicker: KPI headline metric with optional prefix, unit, trend, and status tint.",
      "Timeline: chronological event feed for audit trails, EVV punches, and supervisory visits.",
      "TextDocument: editable rich-text card for care plans, clinical notes, and DQA memos.",
      "MapBlock: interactive dispatch coordinate map for active PCW/RN field visits.",
    ],
  },
  {
    name: "AgencyOS",
    components: [
      "EVVShiftCard",
      "ComplianceGauge",
      "CarePlanMatrix",
      "ClaimScrubCard",
      "PdfSignatureViewer",
    ],
    notes: [
      "EVVShiftCard: live Electronic Visit Verification shift with Sandata sync & clock-out triggers.",
      "ComplianceGauge: Wisconsin DHS 105.17 / EVV / OIG readiness gauge with deficiency sweep trigger.",
      "CarePlanMatrix: client PCST score, weekly authorized vs utilized hours, RN supervision due date, and ADLs.",
      "ClaimScrubCard: 837P Medicaid/MCO claim card with scrubber findings and one-click Scrub/Submit actions.",
      "PdfSignatureViewer: interactive PDF document viewer with live drawable/typed e-signature pad and sealing.",
    ],
  },
];

export const genericLibrary = createLibrary({
  components: [...reactUiComponents, ...customComponents],
  componentGroups: [...(openuiComponentGroups ?? []), ...customGroups],
  root: "Stack",
});
