import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bot, Download, ExternalLink, FileText, Globe, RefreshCw, ShieldAlert } from "lucide-react";
import { api } from "@/lib/api";

/**
 * PCST (F-11133) module.
 *
 * Official path: Wisconsin Human Services System Gateway
 * (https://hssgateway.dhs.wisconsin.gov/, verified 2026-12-22) -> FSIA
 * (https://fsia.wisconsin.gov/), where the PCST is generated and released.
 * WAMS sign-in required; only an authorized LTC FS screener or
 * agency-designated RN may complete the PCST.
 *
 * Automation Assist: PCA OS prepares a credential-free fill plan from a
 * locally recorded screen. Playwright runs only as a local companion on
 * the screener's workstation (tools/pcst_gateway_assist.py), headed, with
 * manual WAMS sign-in and per-field confirmation. The server never holds
 * credentials or a state session and never submits/releases a screen.
 * See docs/pcst-gateway-automation-security.md.
 */
export const HSS_GATEWAY_URL = "https://hssgateway.dhs.wisconsin.gov/";
export const OFFICIAL_PCST_URL = "https://fsia.wisconsin.gov/";

type PcstTab = "gateway" | "assist" | "local";

type Screen = {
  id: string;
  client_name?: string;
  screener_name?: string;
  screen_date?: string;
  total_weekly_units?: number;
  status?: string;
};

function AssistPanel() {
  const [screens, setScreens] = useState<Screen[]>([]);
  const [selected, setSelected] = useState("");
  const [plan, setPlan] = useState<unknown>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [gwStatus, setGwStatus] = useState<{ server_playwright: string; companion: string } | null>(null);

  useEffect(() => {
    api.getPcstGatewayStatus().then((s) => setGwStatus(s)).catch(() => setGwStatus(null));
    (api.listPcstScreens() as Promise<{ screens: Screen[] }>)
      .then((d) => {
        setScreens(d.screens ?? []);
        if (d.screens?.[0]) setSelected(d.screens[0].id);
      })
      .catch((e) => setError(String(e)));
  }, []);

  async function generate() {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      setPlan(await api.pcstAutomationPlan(selected));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  function download() {
    const blob = new Blob([JSON.stringify(plan, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `pcst-plan-${selected}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
      <div className="flex items-start gap-2 rounded-none border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 px-3.5 py-2.5 text-[13px] leading-snug text-[#4fdbc8]">
        <Bot className="mt-0.5 h-4 w-4 shrink-0 text-[#4fdbc8]" />
        <p>
          Playwright assists on <span className="font-semibold">your workstation only</span>: you sign in to WAMS
          yourself, confirm each field, and click submit/release yourself. PCA OS never receives your password or
          state session, and never submits a screen for you.
          {gwStatus && (
            <span className="ml-2 inline-block rounded-full border border-[#4fdbc8]/40 px-2 py-0.5 font-mono text-[10px] uppercase">
              Server: {gwStatus.server_playwright.replaceAll("_", " ")} · {gwStatus.companion}
            </span>
          )}
        </p>
      </div>

      <div className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4">
        <label className="text-sm font-medium text-[#e1e2e8]" htmlFor="pcst-screen">
          Prepared local screen
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          <select
            id="pcst-screen"
            value={selected}
            onChange={(e) => { setSelected(e.target.value); setPlan(null); }}
            className="min-w-64 flex-1 rounded-none border border-[#3e4850] bg-[#0b0e12] px-3.5 py-2 text-sm text-[#e1e2e8]"
          >
            {screens.length === 0 && <option value="">No local screens yet — prepare one in Local ADL Workspace</option>}
            {screens.map((s) => (
              <option key={s.id} value={s.id}>
                {s.client_name ?? s.id} · {s.screen_date ?? ""} · {s.total_weekly_units ?? "?"} units/wk · {s.status ?? ""}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!selected || busy}
            onClick={generate}
            className="rounded-none bg-[#4fdbc8] px-4 py-2 text-sm font-semibold text-[#00354a] hover:bg-[#71f8e4] disabled:opacity-50"
          >
            {busy ? "Generating…" : "Generate fill plan"}
          </button>
          {plan != null && (
            <button
              type="button"
              onClick={download}
              className="flex items-center gap-1.5 rounded-none border border-teal-400 px-4 py-2 text-sm font-semibold text-[#4fdbc8] hover:bg-[#4fdbc8]/10"
            >
              <Download className="h-4 w-4" /> Download plan JSON
            </button>
          )}
        </div>
        {error && <p className="mt-2 text-sm text-[#ffb4ab]">{error}</p>}
        {plan != null && (
          <pre className="mt-3 max-h-72 overflow-auto rounded-none bg-[#0b0e12] p-3 text-xs leading-relaxed text-[#bec8d2]">
            {JSON.stringify(plan, null, 2)}
          </pre>
        )}
      </div>

      <div className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4 text-sm leading-relaxed text-[#bec8d2]">
        <p className="font-semibold text-[#e1e2e8]">Run the local companion</p>
        <pre className="mt-2 overflow-x-auto rounded-none bg-[#0b0e12] p-3 text-xs text-[#bec8d2]">{`pip install playwright && playwright install chromium
python3 tools/pcst_gateway_assist.py --plan pcst-plan-${selected || "<screen>"}.json`}</pre>
        <ol className="mt-3 list-decimal space-y-1 pl-5">
          <li>Browser opens the official gateway — sign in to WAMS yourself.</li>
          <li>Open FSIA → PCST for the client.</li>
          <li>Confirm each field fill in the terminal; unmatched fields stay manual.</li>
          <li>Review every value, then submit/release yourself. Delete the plan file after.</li>
        </ol>
        <p className="mt-2 text-amber-200">
          The plan file contains PHI. Keep it on an encrypted disk and delete it after release.
        </p>
      </div>
    </div>
  );
}

export default function PcstModuleView({ localWorkspace }: { localWorkspace: ReactNode }) {
  const [tab, setTab] = useState<PcstTab>("gateway");
  const [frameKey, setFrameKey] = useState(0);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (tab !== "gateway") return;
    setFrameLoaded(false);
    setLoadTimedOut(false);
    timer.current = window.setTimeout(() => setLoadTimedOut(true), 12000);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [tab, frameKey]);

  const tabs: { id: PcstTab; label: string; icon: ReactNode }[] = [
    { id: "gateway", label: "HSS Gateway", icon: <Globe className="h-4 w-4" /> },
    { id: "assist", label: "Automation Assist", icon: <Bot className="h-4 w-4" /> },
    { id: "local", label: "Local ADL Workspace", icon: <FileText className="h-4 w-4" /> },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-none border border-[#3e4850] bg-[#1d2024] p-1" role="tablist" aria-label="PCST source">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 rounded-none px-3.5 py-1.5 text-sm font-medium transition ${
                tab === t.id ? "bg-[#4fdbc8] text-[#00354a]" : "text-[#bec8d2] hover:text-[#e1e2e8]"
              }`}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {tab === "gateway" && (
            <button
              type="button"
              onClick={() => setFrameKey((k) => k + 1)}
              className="flex items-center gap-1.5 rounded-none border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 text-sm text-[#e1e2e8] hover:border-[#4fdbc8] hover:text-[#e1e2e8]"
            >
              <RefreshCw className="h-4 w-4" /> Reload
            </button>
          )}
          <a
            href={OFFICIAL_PCST_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 rounded-none border border-[#3e4850] bg-[#1d2024] px-3.5 py-1.5 text-sm text-[#e1e2e8] hover:border-[#4fdbc8] hover:text-[#e1e2e8]"
          >
            <ExternalLink className="h-4 w-4" /> FSIA
          </a>
          <a
            href={HSS_GATEWAY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 rounded-none bg-[#4fdbc8] px-3.5 py-1.5 text-sm font-semibold text-[#00354a] hover:bg-[#71f8e4]"
          >
            <ExternalLink className="h-4 w-4" /> Open gateway
          </a>
        </div>
      </div>

      {tab === "gateway" ? (
        <>
          <div className="flex items-start gap-2 rounded-none border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-[13px] leading-snug text-amber-100">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <p>
              Official Wisconsin Human Services System Gateway — choose FSIA for the PCST (F-11133). WAMS sign-in
              required; only an authorized LTC FS screener or agency-designated RN may complete it. If sign-in is
              blank or blocked in the frame, use <span className="font-semibold">Open gateway</span> above. Print the
              Full PCST Report for the chart, then upload it with the PA request on the ForwardHealth Portal.
            </p>
          </div>
          <div className="relative min-h-[560px] flex-1 overflow-hidden rounded-none border border-[#3e4850] bg-white">
            {!frameLoaded && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#0b0e12] px-6 text-center">
                <p className="text-sm text-[#bec8d2]">
                  {loadTimedOut
                    ? "The gateway has not rendered inside the frame — sign-in may require a full window."
                    : "Loading Wisconsin Human Services System Gateway…"}
                </p>
                {loadTimedOut && (
                  <a
                    href={HSS_GATEWAY_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 rounded-none bg-[#4fdbc8] px-4 py-2 text-sm font-semibold text-[#00354a] hover:bg-[#71f8e4]"
                  >
                    <ExternalLink className="h-4 w-4" /> Open hssgateway.dhs.wisconsin.gov
                  </a>
                )}
              </div>
            )}
            <iframe
              key={frameKey}
              src={HSS_GATEWAY_URL}
              title="Wisconsin Human Services System Gateway"
              className="h-full min-h-[560px] w-full border-0"
              onLoad={() => setFrameLoaded(true)}
              referrerPolicy="no-referrer-when-downgrade"
              allow="clipboard-read; clipboard-write"
            />
          </div>
        </>
      ) : tab === "assist" ? (
        <AssistPanel />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">{localWorkspace}</div>
      )}
    </div>
  );
}
