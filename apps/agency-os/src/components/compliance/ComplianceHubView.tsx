import {
  BadgeCheck,
  CheckCircle2,
  FileSignature,
  Link2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { EmptyState, ModalDialog, SlideOverDrawer, StatusPill } from "@/components/ui/ClinicalStates";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

const INPUT_CLS =
  "w-full border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[13px] text-[#e1e2e8] placeholder-[#88929b] focus:border-[#7bd0ff] focus:outline-none";

function CardHeader({
  icon,
  title,
  right,
}: {
  icon: React.ReactNode;
  title: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] bg-[#191c20] px-4 py-3">
      <div className="flex items-center gap-2">
        {icon}
        <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">{title}</h2>
      </div>
      {right}
    </div>
  );
}

export default function ComplianceHubView() {
  const { pushToast, dashboard, openClientEhr, openStaffCrm } = useAgencyStore();
  const [tab, setTab] = useState<"exclusions" | "licensure" | "roi" | "background">("exclusions");

  // Background Clearances & WI DOJ BID Gate
  const [clearances, setClearances] = useState<Array<Record<string, any>>>([]);
  const [bidModalOpen, setBidModalOpen] = useState(false);
  const [bidSaving, setBidSaving] = useState(false);
  const [bidForm, setBidForm] = useState({
    staff_name: "",
    role: "Personal Care Worker (PCW)",
    dob: "1992-05-14",
    ssn_last4: "4912",
  });
  const [dossierStaff, setDossierStaff] = useState<Record<string, any> | null>(null);
  const [dossierLicensure, setDossierLicensure] = useState<Record<string, any> | null>(null);
  const [dossierLoading, setDossierLoading] = useState(false);

  // Exclusions (OIG LEIE / SAM.gov)
  const [leieStatus, setLeieStatus] = useState<Record<string, any> | null>(null);
  const [screenFirst, setScreenFirst] = useState("Dana");
  const [screenLast, setScreenLast] = useState("Whitfield");
  const [screenResult, setScreenResult] = useState<Record<string, any> | null>(null);
  const [samQuery, setSamQuery] = useState("");
  const [samResults, setSamResults] = useState<Record<string, any> | null>(null);
  const [syncingLeie, setSyncingLeie] = useState(false);

  // RN/LPN Licensure & Nursys
  const [licensureRecords, setLicensureRecords] = useState<Array<Record<string, any>>>([]);
  const [nursysStatus, setNursysStatus] = useState<Record<string, any> | null>(null);
  const [staff, setStaff] = useState<Array<Record<string, any>>>([]);
  const [licForm, setLicForm] = useState({
    staff_id: "rn-rachel",
    staff_name: "Rachel Vance, RN",
    license_type: "RN",
    license_number: "WI-RN-204819",
    license_state: "WI",
    status: "ACTIVE",
    verified_by: "Agency Administrator",
    expiration_date: "2028-02-28",
    notes: "Verified via WI DSPS / Nursys",
  });

  // Tokenized ROI e-Signature Links
  const [roiRequests, setRoiRequests] = useState<Array<Record<string, any>>>([]);
  const [roiForm, setRoiForm] = useState({
    client_id: "c-arthur",
    recipient_name: "Arthur Pendelton",
    recipient_email: "family@pendelton.local",
    recipient_phone: "(414) 555-0144",
    role: "Client / POA",
    form_type: "WI DHS F-82009 Authorization for Disclosure of PHI (ROI)",
  });
  const [activeSignToken, setActiveSignToken] = useState<string | null>(null);
  const [sigText, setSigText] = useState("Arthur Pendelton");

  const loadAll = useCallback(async () => {
    try {
      const [leie, lic, nursys, roi, staffRes, bgRes] = await Promise.all([
        api.getLeieStatus().catch(() => null),
        api.listLicensure().catch(() => ({ records: [] }) as Record<string, any>),
        api.getNursysStatus().catch(() => null),
        api.listRoiRequests().catch(() => ({ requests: [] })),
        api.getStaff().catch(() => ({ staff: [] })),
        api.listBackgroundClearances().catch(() => ({ total: 0, clearances: [] })),
      ]);
      setLeieStatus(leie);
      setLicensureRecords(lic.records ?? lic.verifications ?? lic.licenses ?? []);
      setNursysStatus(nursys);
      setRoiRequests(roi.requests ?? []);
      setStaff(staffRes.staff ?? []);
      setClearances(bgRes.clearances ?? []);
    } catch {
      // handled per-call
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleScreenPerson(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api.screenExclusion({
        first_name: screenFirst.trim(),
        last_name: screenLast.trim(),
      });
      setScreenResult(res);
      pushToast(`Exclusion screen completed for ${screenFirst} ${screenLast}`, "success");
    } catch (err) {
      pushToast(`Screening error: ${String(err)}`, "error");
    }
  }

  async function handleVerifyLicense(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.verifyLicensure(licForm);
      pushToast(`Recorded ${licForm.license_type} license verification for ${licForm.staff_name}`, "success");
      await loadAll();
    } catch (err) {
      pushToast(`Licensure save failed: ${String(err)}`, "error");
    }
  }

  async function handleCreateRoi(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api.createRoiRequest(roiForm);
      pushToast(`Created tokenized ROI e-Sign link (${res.token || res.id || "ready"})`, "success");
      await loadAll();
    } catch (err) {
      pushToast(`Create ROI failed: ${String(err)}`, "error");
    }
  }

  async function handleSignRoiToken(token: string) {
    try {
      await api.signRoiToken(token, `<svg><text>${sigText}</text></svg>`);
      pushToast(`Signed & sealed ROI token ${token.slice(0, 10)}…`, "success");
      setActiveSignToken(null);
      await loadAll();
    } catch (err) {
      pushToast(`ROI sign failed: ${String(err)}`, "error");
    }
  }

  async function handleOrderBid(e: React.FormEvent) {
    e.preventDefault();
    if (!bidForm.staff_name.trim()) return;
    setBidSaving(true);
    try {
      const res = await api.orderBidCheck({
        staff_name: bidForm.staff_name.trim(),
        role: bidForm.role,
        dob: bidForm.dob,
        ssn_last4: bidForm.ssn_last4,
      });
      pushToast(`WI DOJ BID F-00180 ordered for ${bidForm.staff_name.trim()} (${res.status ?? "CLEARED"})`, "success");
      setBidModalOpen(false);
      setBidForm({ staff_name: "", role: "Personal Care Worker (PCW)", dob: "1992-05-14", ssn_last4: "4912" });
      await loadAll();
    } catch (err) {
      pushToast(`BID order failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setBidSaving(false);
    }
  }

  async function openDossier(record: Record<string, any>) {
    setDossierStaff(record);
    setDossierLicensure(null);
    const sid = record.staff_id || record.id;
    if (!sid) return;
    setDossierLoading(true);
    try {
      setDossierLicensure(await api.getStaffLicensure(String(sid)));
    } catch {
      setDossierLicensure(null);
    } finally {
      setDossierLoading(false);
    }
  }

  const TABS = [
    { id: "exclusions", label: "OIG LEIE & SAM.gov" },
    { id: "background", label: `Background & BID (${clearances.length})` },
    { id: "licensure", label: `RN/LPN Licensure (${licensureRecords.length})` },
    { id: "roi", label: `ROI e-Sign Links (${roiRequests.length})` },
  ] as const;

  const leieRecords = leieStatus?.record_count ?? leieStatus?.total_records ?? 0;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#3e4850] pb-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#7bd0ff]">
            Regulatory &amp; Credentialing Console · WI DHS 105.17
          </div>
          <h1 className="mt-0.5 text-lg font-semibold tracking-tight text-[#e1e2e8]">
            Exclusions (OIG/SAM), RN Licensure &amp; ROI e-Sign
          </h1>
        </div>
        <div className="flex items-center gap-1 border border-[#3e4850] bg-[#191c20] p-1 text-xs">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 font-mono text-[11px] uppercase tracking-wide transition ${
                tab === t.id
                  ? "border-l-2 border-[#7bd0ff] bg-[#272a2f] text-[#e1e2e8]"
                  : "text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* AIS / Compliance Telemetry Strip */}
      <section
        aria-label="Compliance Telemetry"
        className="grid grid-cols-1 border border-[#3e4850] bg-[#191c20] sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="flex items-center justify-between border-b border-[#3e4850] p-3.5 sm:border-b-0 sm:border-r">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">LEIE Cache</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#e1e2e8]">
              {leieStatus ? (leieStatus.status || (leieStatus.loaded ? "LOADED" : "READY")) : "READY"}
            </div>
          </div>
          <ShieldCheck className="h-4 w-4 text-[#7bd0ff]" />
        </div>
        <div className="flex items-center justify-between border-b border-[#3e4850] p-3.5 lg:border-b-0 lg:border-r">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">Exclusion Records</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#4fdbc8]">{leieRecords}</div>
          </div>
          <ShieldAlert className="h-4 w-4 text-[#4fdbc8]" />
        </div>
        <div className="flex items-center justify-between border-b border-[#3e4850] p-3.5 sm:border-b-0 sm:border-r">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">RN / LPN Ledger</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#7bd0ff]">{licensureRecords.length}</div>
          </div>
          <BadgeCheck className="h-4 w-4 text-[#7bd0ff]" />
        </div>
        <div className="flex items-center justify-between p-3.5">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">ROI e-Sign Tokens</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#4fdbc8]">{roiRequests.length}</div>
          </div>
          <Link2 className="h-4 w-4 text-[#4fdbc8]" />
        </div>
      </section>

      {tab === "exclusions" && (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
          {/* OIG LEIE Status & Individual Screening */}
          <section className="border border-[#3e4850] bg-[#1d2024] text-xs">
            <CardHeader
              icon={<ShieldCheck className="h-4 w-4 text-[#4fdbc8]" />}
              title="OIG LEIE Federal Exclusion Screening"
              right={
                <button
                  type="button"
                  disabled={syncingLeie}
                  onClick={async () => {
                    setSyncingLeie(true);
                    try {
                      const res = await api.syncLeie();
                      pushToast(`OIG LEIE sync: ${res.status || "complete"}`, "info");
                      await loadAll();
                    } catch (err) {
                      pushToast(`LEIE sync: ${String(err)}`, "error");
                    } finally {
                      setSyncingLeie(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 border border-[#3e4850] bg-[#272a2f] px-3 py-1.5 font-mono text-[11px] text-[#7bd0ff] transition-colors hover:border-[#7bd0ff]/60 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingLeie ? "animate-spin" : ""}`} />
                  Sync OIG LEIE CSV
                </button>
              }
            />
            <div className="space-y-4 p-4">
              {leieStatus && (
                <div className="border border-[#3e4850] bg-[#0b0e12] p-3 font-mono text-[11px] leading-relaxed text-[#bec8d2]">
                  <div>
                    <strong className="text-[#88929b]">LEIE Cache Status:</strong>{" "}
                    <span className="text-[#4fdbc8]">
                      {leieStatus.status || (leieStatus.loaded ? "LOADED" : "READY")}
                    </span>{" "}
                    · <strong className="text-[#88929b]">Records:</strong> {leieRecords}
                  </div>
                  {leieStatus.note && <p className="mt-1 text-[#88929b]">{leieStatus.note}</p>}
                </div>
              )}

              <form onSubmit={handleScreenPerson} className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    value={screenFirst}
                    onChange={(e) => setScreenFirst(e.target.value)}
                    placeholder="First Name *"
                    className={INPUT_CLS}
                  />
                  <input
                    required
                    value={screenLast}
                    onChange={(e) => setScreenLast(e.target.value)}
                    placeholder="Last Name *"
                    className={INPUT_CLS}
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 border border-[#4fdbc8] bg-[#4fdbc8]/10 px-4 py-2 font-semibold text-[#4fdbc8] transition-colors hover:bg-[#4fdbc8]/20"
                >
                  <Search className="h-3.5 w-3.5" />
                  Run OIG LEIE + SAM.gov Screen
                </button>
              </form>

              {screenResult && (
                <pre className="max-h-64 overflow-auto border border-[#3e4850] bg-[#0b0e12] p-3 font-mono text-[11px] leading-relaxed text-[#4fdbc8]">
                  {JSON.stringify(screenResult, null, 2)}
                </pre>
              )}
            </div>
          </section>

          {/* SAM.gov Direct Search */}
          <section className="border border-[#3e4850] bg-[#1d2024] text-xs">
            <CardHeader
              icon={<ShieldAlert className="h-4 w-4 text-[#e0b252]" />}
              title="SAM.gov Federal Debarment Search"
              right={
                <span className="border border-[#3e4850] bg-[#191c20] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#88929b]">
                  Federal
                </span>
              }
            />
            <div className="space-y-4 p-4">
              <div className="flex gap-2">
                <input
                  value={samQuery}
                  onChange={(e) => setSamQuery(e.target.value)}
                  placeholder="Search entity or individual name in SAM.gov..."
                  className={`${INPUT_CLS} flex-1`}
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!samQuery.trim()) return;
                    try {
                      const res = await api.searchSam(samQuery.trim());
                      setSamResults(res);
                    } catch (err) {
                      pushToast(`SAM search: ${String(err)}`, "error");
                    }
                  }}
                  className="bg-[#7bd0ff] px-4 py-2 font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
                >
                  Query SAM.gov
                </button>
              </div>
              {samResults ? (
                <pre className="max-h-72 overflow-auto border border-[#3e4850] bg-[#0b0e12] p-3 font-mono text-[11px] leading-relaxed text-[#7bd0ff]">
                  {JSON.stringify(samResults, null, 2)}
                </pre>
              ) : (
                <p className="border border-dashed border-[#3e4850] bg-[#0b0e12] p-6 text-center font-mono text-[11px] text-[#88929b]">
                  No SAM.gov query executed this session.
                </p>
              )}
            </div>
          </section>
        </div>
      )}

      {tab === "licensure" && (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-3">
          <section className="border border-[#3e4850] bg-[#1d2024] text-xs lg:col-span-2">
            <CardHeader
              icon={<BadgeCheck className="h-4 w-4 text-[#7bd0ff]" />}
              title={`RN / LPN Licensure Verification Ledger (${licensureRecords.length})`}
              right={
                nursysStatus && (
                  <span className="border border-[#3e4850] bg-[#191c20] px-2.5 py-1 font-mono text-[10px] uppercase text-[#bec8d2]">
                    Nursys: {nursysStatus.status || "CONFIG_CHECK"}
                  </span>
                )
              }
            />
            <div className="space-y-2 p-4">
              {licensureRecords.length === 0 ? (
                <p className="border border-dashed border-[#3e4850] bg-[#0b0e12] p-6 text-center font-mono text-[11px] text-[#88929b]">
                  No licensure verification records yet. Record a WI DSPS / Nursys verification on the right.
                </p>
              ) : (
                licensureRecords.map((rec, idx) => (
                  <div
                    key={rec.id || idx}
                    className="flex flex-wrap items-center justify-between gap-2 border border-[#3e4850] bg-[#0b0e12] p-3.5"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => rec.staff_id && openStaffCrm(rec.staff_id)}
                        className="font-semibold text-[#7bd0ff] hover:underline"
                      >
                        {rec.staff_name}
                      </button>
                      <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#88929b]">
                        {rec.license_type} #{rec.license_number || "N/A"} ({rec.license_state || "WI"}) · Exp:{" "}
                        {rec.expiration_date || "—"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void openDossier(rec)}
                        className="rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-[var(--pca-hover)]"
                        style={{ borderColor: "var(--pca-border-strong)", color: "var(--pca-accent)" }}
                      >
                        Dossier
                      </button>
                      <span className="inline-flex items-center gap-1 border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#4fdbc8]">
                        <CheckCircle2 className="h-3 w-3" />
                        {rec.status}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="border border-[#3e4850] bg-[#1d2024] text-xs">
            <CardHeader
              icon={<UserCheck className="h-4 w-4 text-[#4fdbc8]" />}
              title="Record License Verification"
            />
            <form onSubmit={handleVerifyLicense} className="space-y-2.5 p-4">
              <select
                value={licForm.staff_id}
                onChange={(e) => {
                  const chosen = staff.find((s) => s.id === e.target.value);
                  setLicForm((f) => ({
                    ...f,
                    staff_id: e.target.value,
                    staff_name: chosen?.name || f.staff_name,
                  }));
                }}
                className={INPUT_CLS}
              >
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  value={licForm.license_type}
                  onChange={(e) => setLicForm((f) => ({ ...f, license_type: e.target.value }))}
                  placeholder="Type (RN/LPN)"
                  className={INPUT_CLS}
                />
                <input
                  value={licForm.license_number}
                  onChange={(e) => setLicForm((f) => ({ ...f, license_number: e.target.value }))}
                  placeholder="License #"
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              <input
                type="date"
                value={licForm.expiration_date}
                onChange={(e) => setLicForm((f) => ({ ...f, expiration_date: e.target.value }))}
                className={`${INPUT_CLS} font-mono tabular-nums`}
              />
              <button
                type="submit"
                className="w-full bg-[#7bd0ff] py-2 font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
              >
                Save Verified License
              </button>
            </form>
          </section>
        </div>
      )}

      {tab === "roi" && (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-3">
          <section className="border border-[#3e4850] bg-[#1d2024] text-xs lg:col-span-2">
            <CardHeader
              icon={<Link2 className="h-4 w-4 text-[#7bd0ff]" />}
              title={`External Tokenized ROI e-Signature Requests (${roiRequests.length})`}
            />
            <div className="space-y-3 p-4">
            <div className="space-y-2">
              {roiRequests.length === 0 ? (
                <p className="border border-dashed border-[#3e4850] bg-[#0b0e12] p-6 text-center font-mono text-[11px] text-[#88929b]">
                  No ROI e-Signature links created yet. Generate one on the right.
                </p>
              ) : (
                roiRequests.map((r, idx) => (
                  <div
                    key={r.id || r.token || idx}
                    className="flex flex-wrap items-center justify-between gap-2 border border-[#3e4850] bg-[#0b0e12] p-3.5"
                  >
                    <div>
                      <p className="font-semibold text-[#e1e2e8]">
                        {r.recipient_name} ·{" "}
                        <button
                          type="button"
                          onClick={() => r.client_id && openClientEhr(r.client_id)}
                          className="text-[#7bd0ff] hover:underline"
                        >
                          {r.client_id}
                        </button>
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-[#88929b]">
                        {r.form_type} · Token: {String(r.token || "").slice(0, 14)}…
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                          r.status === "SIGNED"
                            ? "border-[#4fdbc8]/50 bg-[#4fdbc8]/10 text-[#4fdbc8]"
                            : "border-[#e0b252]/50 bg-[#e0b252]/10 text-[#e0b252]"
                        }`}
                      >
                        {r.status}
                      </span>
                      {r.status !== "SIGNED" && r.token && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSignToken(r.token);
                            setSigText(r.recipient_name || "Authorized Signer");
                          }}
                          className="inline-flex items-center gap-1 bg-[#7bd0ff] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                        >
                          <FileSignature className="h-3 w-3" />
                          Sign Token
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {activeSignToken && (
              <div className="space-y-2.5 border border-[#7bd0ff]/40 bg-[#7bd0ff]/5 p-4">
                <p className="font-semibold text-[#7bd0ff]">Complete External ROI Signature ({activeSignToken.slice(0, 12)}…)</p>
                <input
                  value={sigText}
                  onChange={(e) => setSigText(e.target.value)}
                  className="w-full border border-[#3e4850] bg-[#0b0e12] px-3 py-2 font-serif italic text-[#e1e2e8] focus:border-[#7bd0ff] focus:outline-none"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSignRoiToken(activeSignToken)}
                    className="border border-[#4fdbc8] bg-[#4fdbc8]/10 px-3.5 py-1.5 font-semibold text-[#4fdbc8] hover:bg-[#4fdbc8]/20"
                  >
                    Seal ROI Signature
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSignToken(null)}
                    className="border border-[#3e4850] bg-[#272a2f] px-3 py-1.5 text-[#bec8d2] hover:text-[#e1e2e8]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
            </div>
          </section>

          <section className="border border-[#3e4850] bg-[#1d2024] text-xs">
            <CardHeader
              icon={<FileSignature className="h-4 w-4 text-[#4fdbc8]" />}
              title="Generate Tokenized ROI Link"
            />
            <form onSubmit={handleCreateRoi} className="space-y-2.5 p-4">
              <select
                value={roiForm.client_id}
                onChange={(e) => setRoiForm((f) => ({ ...f, client_id: e.target.value }))}
                className={INPUT_CLS}
              >
                {(dashboard?.new_clients ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                required
                value={roiForm.recipient_name}
                onChange={(e) => setRoiForm((f) => ({ ...f, recipient_name: e.target.value }))}
                placeholder="Signer / Recipient Name *"
                className={INPUT_CLS}
              />
              <input
                value={roiForm.recipient_email}
                onChange={(e) => setRoiForm((f) => ({ ...f, recipient_email: e.target.value }))}
                placeholder="Recipient Email"
                className={INPUT_CLS}
              />
              <button
                type="submit"
                className="w-full bg-[#7bd0ff] py-2 font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
              >
                Create Secure ROI e-Sign Link
              </button>
            </form>
          </section>
        </div>
      )}

      {tab === "background" && (
        <section className="pca-surface overflow-hidden rounded-2xl">
          <div
            className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
            style={{ borderColor: "var(--pca-border)" }}
          >
            <div>
              <h2 className="text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>
                Caregiver Background Clearances &amp; WI DOJ BID Gate (F-00180)
              </h2>
              <p className="text-xs" style={{ color: "var(--pca-muted)" }}>
                Track Wis. Stat. § 50.065 disclosures, DOJ checks, OIG LEIE, and SAM.gov clearance status.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBidModalOpen(true)}
              className="rounded-full px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: "var(--pca-accent)" }}
            >
              + Order BID F-00180
            </button>
          </div>
          <div className="p-5">
            {clearances.length === 0 ? (
              <EmptyState
                icon={<ShieldCheck className="h-5 w-5" />}
                title="No background clearance records"
                description="Order a statutory WI DOJ BID F-00180 check to begin caregiver onboarding."
                action={
                  <button
                    type="button"
                    onClick={() => setBidModalOpen(true)}
                    className="rounded-full px-4 py-2 text-xs font-semibold text-white"
                    style={{ backgroundColor: "var(--pca-accent)" }}
                  >
                    Order BID Check
                  </button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b" style={{ borderColor: "var(--pca-border)", color: "var(--pca-subtle)" }}>
                    <tr>
                      <th className="py-2 pr-3 font-semibold">Staff Member</th>
                      <th className="px-3 py-2 font-semibold">Role</th>
                      <th className="px-3 py-2 font-semibold">DOJ</th>
                      <th className="px-3 py-2 font-semibold">OIG</th>
                      <th className="px-3 py-2 font-semibold">SAM</th>
                      <th className="px-3 py-2 font-semibold">BID Date</th>
                      <th className="py-2 pl-3 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: "var(--pca-border)" }}>
                    {clearances.map((row) => (
                      <tr key={row.id} className="transition-colors hover:bg-[var(--pca-hover)]">
                        <td className="py-3 pr-3 font-semibold" style={{ color: "var(--pca-ink)" }}>{row.name}</td>
                        <td className="px-3 py-3" style={{ color: "var(--pca-muted)" }}>{row.role}</td>
                        <td className="px-3 py-3">
                          <StatusPill tone={row.doj_status === "CLEARED" ? "success" : "warning"}>{row.doj_status}</StatusPill>
                        </td>
                        <td className="px-3 py-3">
                          <StatusPill tone={row.oig_status === "CLEARED" || row.oig_status === "CLEAR" ? "success" : "warning"}>{row.oig_status}</StatusPill>
                        </td>
                        <td className="px-3 py-3">
                          <StatusPill tone={row.sam_status === "CLEARED" || row.sam_status === "CLEAR" ? "success" : "warning"}>{row.sam_status}</StatusPill>
                        </td>
                        <td className="px-3 py-3 font-mono" style={{ color: "var(--pca-muted)" }}>{row.bid_date ?? "—"}</td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() => void openDossier(row)}
                            className="text-xs font-semibold"
                            style={{ color: "var(--pca-accent)" }}
                          >
                            Dossier →
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Window Pop-Up: Order WI DOJ BID F-00180 */}
      <ModalDialog
        open={bidModalOpen}
        onClose={() => setBidModalOpen(false)}
        eyebrow="Wis. Stat. § 50.065 Gate"
        title="Order WI DOJ BID F-00180 Check"
        subtitle="Record a caregiver Background Information Disclosure check."
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setBidModalOpen(false)}
              className="rounded-full border px-4 py-1.5 text-xs font-medium"
              style={{ borderColor: "var(--pca-border-strong)", color: "var(--pca-ink)" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="order-bid-form"
              disabled={bidSaving}
              className="rounded-full px-5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: "var(--pca-accent)" }}
            >
              {bidSaving ? "Ordering…" : "Submit BID Order"}
            </button>
          </>
        }
      >
        <form id="order-bid-form" onSubmit={(e) => void handleOrderBid(e)} className="space-y-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold" style={{ color: "var(--pca-muted)" }}>Full Legal Name *</label>
            <input
              required
              className="pca-input"
              value={bidForm.staff_name}
              onChange={(e) => setBidForm((f) => ({ ...f, staff_name: e.target.value }))}
              placeholder="e.g. Jordan Rivera"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold" style={{ color: "var(--pca-muted)" }}>Role</label>
            <select className="pca-input" value={bidForm.role} onChange={(e) => setBidForm((f) => ({ ...f, role: e.target.value }))}>
              <option>Personal Care Worker (PCW)</option>
              <option>Registered Nurse (RN)</option>
              <option>Licensed Practical Nurse (LPN)</option>
              <option>Agency Coordinator</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold" style={{ color: "var(--pca-muted)" }}>Date of Birth</label>
              <input type="date" className="pca-input" value={bidForm.dob} onChange={(e) => setBidForm((f) => ({ ...f, dob: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold" style={{ color: "var(--pca-muted)" }}>SSN Last 4</label>
              <input maxLength={4} className="pca-input font-mono" value={bidForm.ssn_last4} onChange={(e) => setBidForm((f) => ({ ...f, ssn_last4: e.target.value.replace(/\D/g, "") }))} />
            </div>
          </div>
        </form>
      </ModalDialog>

      {/* Slide-Out Drawer: Staff Clearance & Licensure Dossier */}
      <SlideOverDrawer
        open={Boolean(dossierStaff)}
        onClose={() => setDossierStaff(null)}
        eyebrow="Compliance Dossier"
        title={dossierStaff?.name ?? dossierStaff?.staff_name ?? "Staff Member"}
        subtitle={dossierStaff?.role ?? dossierStaff?.license_type}
        size="md"
        badge={
          dossierStaff && (
            <StatusPill tone={dossierStaff.overall_status === "CLEARED" || dossierStaff.status === "ACTIVE" ? "success" : "warning"} dot>
              {dossierStaff.overall_status ?? dossierStaff.status ?? "RECORD"}
            </StatusPill>
          )
        }
      >
        {dossierStaff && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl border p-4" style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}>
              <dl className="space-y-2">
                {Object.entries(dossierStaff)
                  .filter(([, v]) => v !== null && v !== undefined && typeof v !== "object")
                  .map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 border-b pb-1.5 last:border-b-0 last:pb-0" style={{ borderColor: "var(--pca-border)" }}>
                      <dt style={{ color: "var(--pca-subtle)" }}>{k.replaceAll("_", " ")}</dt>
                      <dd className="text-right font-medium" style={{ color: "var(--pca-ink)" }}>{String(v)}</dd>
                    </div>
                  ))}
              </dl>
            </div>
            <div className="rounded-2xl border p-4" style={{ backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border)" }}>
              <p className="mb-2 font-semibold" style={{ color: "var(--pca-ink)" }}>
                Live Licensure Lookup (`/api/licensure/staff`)
              </p>
              {dossierLoading ? (
                <p style={{ color: "var(--pca-subtle)" }}>Checking licensure status…</p>
              ) : dossierLicensure ? (
                <pre className="max-h-48 overflow-auto font-mono text-[10px]" style={{ color: "var(--pca-muted)" }}>
                  {JSON.stringify(dossierLicensure, null, 2)}
                </pre>
              ) : (
                <p style={{ color: "var(--pca-subtle)" }}>No additional licensure verification on file.</p>
              )}
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
