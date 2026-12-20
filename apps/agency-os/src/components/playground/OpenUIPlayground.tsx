import { Code2, Play, Terminal } from "lucide-react";
import { useState } from "react";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { useAgencyStore } from "@/store/agencyStore";

const EXAMPLES: Record<string, { label: string; code: string }> = {
  pa_pdf: {
    label: "PDF Signature Viewer",
    code: `root = Stack([hdr, pdf], "column", "m")
hdr = Card([CardHeader("Interactive DHS Form Signer", "Served dynamically by Nurse Rachel AI")])
pdf = PdfSignatureViewer("demo-f82009", "HIPAA Release of Information (ROI)", "F-82009", "Eleanor Vance", "Client / Authorized Rep", "/api/forms/template/F-82009/pdf", "PENDING")`,
  },
  evv_dispatch: {
    label: "EVV Dispatch & Map",
    code: `root = Stack([m, s1], "column", "m")
m = MapBlock("Milwaukee Active PCW Dispatch", "Wisconsin Sandata EVV", [{"lat": 43.0389, "lng": -87.9065, "label": "Eleanor Vance", "detail": "Maria Gonzalez · IN_PROGRESS", "status": "active"}, {"lat": 43.0642, "lng": -87.9673, "label": "Robert Kowalski", "detail": "David Kim · COMPLETED", "status": "completed"}])
s1 = EVVShiftCard("SH-4021", "Eleanor Vance", "Maria Gonzalez, PCW", "IN_PROGRESS", "2026-12-06 08:00", "Active", "SYNCED", "T1019", 12, "IN_GEOFENCE (18ft)")`,
  },
  billing_rcm: {
    label: "837P Billing & Scrubber",
    code: `root = Stack([pie, c1], "column", "m")
pie = PieChart(["ForwardHealth", "My Choice WI", "iCare MCO"], [4820, 2940, 1680], "donut")
c1 = ClaimScrubCard("CLM-837P-01", "Eleanor Vance", "Wisconsin ForwardHealth", 747.52, 128, "T1019", "SCRUBBED_CLEAN", [])`,
  },
  compliance_dqa: {
    label: "DHS 105.17 Compliance",
    code: `root = Stack([g, tl], "column", "m")
g = ComplianceGauge("Wisconsin DHS 105.17 Survey Readiness", 98, "All 50/60-day RN visits and EVV geofences verified", 0, "WI Admin Code DHS 105.17", "Run Deficiency Sweep", "Run DHS 105.17 deficiency sweep")
tl = Timeline([{"time": "08:02", "title": "EVV Clock-In Geofence Verified", "actor": "Maria Gonzalez, PCW", "status": "success"}, {"time": "07:45", "title": "F-11018 PA/RF Packet Sealed", "actor": "Rachel Vance, RN", "status": "success"}], "Cryptographic Audit Trail")`,
  },
};

interface OpenUIPlaygroundProps {
  actionHandlers: OpenUIActionHandlers;
}

const LABEL = "font-mono [font-family:var(--font-mono)] uppercase tracking-[0.08em]";

export default function OpenUIPlayground({
  actionHandlers,
}: OpenUIPlaygroundProps) {
  const { saveArtifact } = useAgencyStore();
  const [activeKey, setActiveKey] = useState<string>("pa_pdf");
  const [code, setCode] = useState<string>(EXAMPLES.pa_pdf.code);

  return (
    <div className="flex min-h-full flex-col gap-3 bg-[#0b0e12] p-4 text-[#e1e2e8]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border border-[#3e4850] bg-[#191c20] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Terminal className="h-4 w-4 shrink-0 text-[#7bd0ff]" />
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold leading-none tracking-tight text-[#e1e2e8]">
              OpenUI Playground
            </h1>
            <p className={`${LABEL} mt-1 text-[10px] text-[#88929b]`}>
              Adapted from GAIA /dev/openui-samples · Live DSL
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="border border-[#4fdbc8] bg-[#1d2024] px-2.5 py-1 font-mono text-[11px] tabular-nums text-[#4fdbc8] [font-family:var(--font-mono)]">
            Nurse Rachel · HIPAA · AIS 0.98 (GREEN)
          </span>
          <span className={`${LABEL} border border-[#7bd0ff] bg-[#7bd0ff]/10 px-2.5 py-1 text-[10px] text-[#7bd0ff]`}>
            DRAFT-07 VALID
          </span>
        </div>
      </header>

      {/* Preset bar */}
      <section className="border border-[#3e4850] bg-[#1d2024] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`${LABEL} text-[10px] text-[#88929b]`}>Presets:</span>
          {Object.entries(EXAMPLES).map(([key, ex]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setActiveKey(key);
                setCode(ex.code);
              }}
              className={`border px-2 py-0.5 text-[11px] transition-colors ${
                activeKey === key
                  ? "border-[#7bd0ff] bg-[#272a2f] text-[#7bd0ff]"
                  : "border-[#3e4850] bg-[#0b0e12] text-[#bec8d2] hover:border-[#7bd0ff] hover:text-[#e1e2e8]"
              }`}
            >
              {ex.label}
            </button>
          ))}
        </div>
      </section>

      {/* Split editor / preview */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-2">
        <section className="flex min-h-0 flex-col border border-[#3e4850] bg-[#191c20]">
          <div className="flex shrink-0 items-center justify-between border-b border-[#3e4850] px-3 py-2">
            <div className="flex items-center gap-2">
              <Code2 className="h-3.5 w-3.5 text-[#7bd0ff]" />
              <span className={`${LABEL} text-[11px] font-semibold text-[#bec8d2]`}>
                OpenUI Lang DSL
              </span>
            </div>
            <span className="border border-[#4fdbc8] px-1.5 py-0.5 font-mono text-[10px] text-[#4fdbc8] [font-family:var(--font-mono)]">
              EDITABLE
            </span>
          </div>
          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            rows={18}
            spellCheck={false}
            className="min-h-[360px] flex-1 resize-none border-0 bg-[#0b0e12] p-3 font-mono text-[11px] leading-relaxed text-[#e1e2e8] outline-none [font-family:var(--font-mono)] focus:ring-1 focus:ring-[#7bd0ff]"
          />
        </section>

        <section className="flex min-h-0 flex-col border border-[#3e4850] bg-[#191c20]">
          <div className="flex shrink-0 items-center justify-between border-b border-[#3e4850] px-3 py-2">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 bg-[#4fdbc8]" />
              <span className={`${LABEL} text-[11px] font-semibold text-[#bec8d2]`}>
                Live Component Preview
              </span>
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-[#88929b] [font-family:var(--font-mono)]">
              <Play className="h-3 w-3" />
              {EXAMPLES[activeKey]?.label ?? "Custom"}
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto bg-[#0b0e12] p-4">
            <div className="mx-auto w-full max-w-2xl border border-[#3e4850] bg-[#1d2024] p-4">
              <OpenUIRenderer
                code={code}
                actionHandlers={actionHandlers}
                onSaveArtifact={(dsl) =>
                  void saveArtifact(
                    `Playground: ${EXAMPLES[activeKey]?.label ?? "Custom"}`,
                    dsl,
                    "OpenUI Playground",
                  )
                }
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
