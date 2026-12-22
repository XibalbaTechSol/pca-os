import { useEffect, useRef, useState, type ReactNode } from "react";
import { ExternalLink, FileText, Globe, RefreshCw, ShieldAlert } from "lucide-react";

/**
 * Official web-based PCST platform.
 * ForwardHealth PCST Instructions F-11133A: "Providers can fill out the PCST
 * online at https://fsia.wisconsin.gov/" — Wisconsin DHS Functional Screen
 * Information Access (FSIA), WAMS logon required. The PCST is generated and
 * released there; PCA OS embeds it and keeps the local ADL workspace as a
 * secondary prep tab. If FSIA sends X-Frame-Options / frame-ancestors (or the
 * WAMS sign-in refuses framing), the frame stays blank — the link-out bar
 * below is the fallback and is always visible.
 */
export const OFFICIAL_PCST_URL = "https://fsia.wisconsin.gov/";

type PcstTab = "official" | "local";

export default function PcstModuleView({ localWorkspace }: { localWorkspace: ReactNode }) {
  const [tab, setTab] = useState<PcstTab>("official");
  const [frameKey, setFrameKey] = useState(0);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (tab !== "official") return;
    setFrameLoaded(false);
    setLoadTimedOut(false);
    timer.current = window.setTimeout(() => setLoadTimedOut(true), 12000);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [tab, frameKey]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-full border border-slate-700 bg-slate-900/80 p-1" role="tablist" aria-label="PCST source">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "official"}
            onClick={() => setTab("official")}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
              tab === "official" ? "bg-teal-500 text-slate-950" : "text-slate-300 hover:text-white"
            }`}
          >
            <Globe className="h-4 w-4" /> Official FSIA PCST
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "local"}
            onClick={() => setTab("local")}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
              tab === "local" ? "bg-teal-500 text-slate-950" : "text-slate-300 hover:text-white"
            }`}
          >
            <FileText className="h-4 w-4" /> Local ADL Workspace
          </button>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {tab === "official" && (
            <button
              type="button"
              onClick={() => setFrameKey((k) => k + 1)}
              className="flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-sm text-slate-200 hover:border-teal-400 hover:text-white"
            >
              <RefreshCw className="h-4 w-4" /> Reload
            </button>
          )}
          <a
            href={OFFICIAL_PCST_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 rounded-full bg-teal-500 px-3.5 py-1.5 text-sm font-semibold text-slate-950 hover:bg-teal-400"
          >
            <ExternalLink className="h-4 w-4" /> Open official PCST
          </a>
        </div>
      </div>

      {tab === "official" ? (
        <>
          <div className="flex items-start gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-[13px] leading-snug text-amber-100">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <p>
              Official Wisconsin DHS FSIA platform (F-11133) — WAMS sign-in required; only an authorized LTC FS screener
              or agency-designated RN may complete the PCST. If the frame below is blank or sign-in is blocked, the
              state site is refusing embedding: use <span className="font-semibold">Open official PCST</span> above.
              Print the Full PCST Report for the chart, then upload it with the PA request on the ForwardHealth Portal.
            </p>
          </div>
          <div className="relative min-h-[560px] flex-1 overflow-hidden rounded-3xl border border-slate-700 bg-white">
            {!frameLoaded && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-slate-950 px-6 text-center">
                <p className="text-sm text-slate-300">
                  {loadTimedOut
                    ? "The official platform has not rendered inside the frame — it may block embedding or require sign-in in a full window."
                    : "Loading official FSIA PCST platform…"}
                </p>
                {loadTimedOut && (
                  <a
                    href={OFFICIAL_PCST_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 rounded-full bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-teal-400"
                  >
                    <ExternalLink className="h-4 w-4" /> Open fsia.wisconsin.gov
                  </a>
                )}
              </div>
            )}
            <iframe
              key={frameKey}
              src={OFFICIAL_PCST_URL}
              title="Official ForwardHealth PCST — Wisconsin FSIA"
              className="h-full min-h-[560px] w-full border-0"
              onLoad={() => setFrameLoaded(true)}
              referrerPolicy="no-referrer-when-downgrade"
              allow="clipboard-read; clipboard-write"
            />
          </div>
        </>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">{localWorkspace}</div>
      )}
    </div>
  );
}
