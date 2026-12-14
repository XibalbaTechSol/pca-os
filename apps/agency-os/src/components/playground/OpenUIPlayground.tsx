import { Code2 } from "lucide-react";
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

export default function OpenUIPlayground({
  actionHandlers,
}: OpenUIPlaygroundProps) {
  const { saveArtifact } = useAgencyStore();
  const [activeKey, setActiveKey] = useState<string>("pa_pdf");
  const [code, setCode] = useState<string>(EXAMPLES.pa_pdf.code);

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 p-5 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Code2 className="h-4 w-4 text-[#00bbff]" />
            <span className="text-xs font-medium uppercase tracking-wider text-[#00bbff]">
              Adapted from GAIA /dev/openui-samples
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
            OpenUI Live DSL Playground
          </h1>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(EXAMPLES).map(([key, ex]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setActiveKey(key);
                setCode(ex.code);
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                activeKey === key
                  ? "bg-[#00bbff] text-black"
                  : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
              }`}
            >
              {ex.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex flex-col rounded-2xl bg-zinc-900 p-4">
          <span className="mb-2 font-mono text-xs text-zinc-400">
            OpenUI Lang DSL
          </span>
          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            rows={18}
            spellCheck={false}
            className="flex-1 resize-y rounded-xl bg-zinc-950 p-3.5 font-mono text-xs leading-relaxed text-zinc-200 outline-none focus:ring-1 focus:ring-[#00bbff]"
          />
        </div>
        <div className="rounded-2xl bg-zinc-900/60 p-4">
          <span className="mb-2 block font-mono text-xs text-zinc-400">
            Live Rendered Output
          </span>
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
    </div>
  );
}
