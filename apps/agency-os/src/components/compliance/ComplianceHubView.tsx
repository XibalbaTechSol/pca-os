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
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

export default function ComplianceHubView() {
  const { pushToast, dashboard, openClientEhr, openStaffCrm } = useAgencyStore();
  const [tab, setTab] = useState<"exclusions" | "licensure" | "roi">("exclusions");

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
      const [leie, lic, nursys, roi, staffRes] = await Promise.all([
        api.getLeieStatus().catch(() => null),
        api.listLicensure().catch(() => ({ records: [] }) as Record<string, any>),
        api.getNursysStatus().catch(() => null),
        api.listRoiRequests().catch(() => ({ requests: [] })),
        api.getStaff().catch(() => ({ staff: [] })),
      ]);
      setLeieStatus(leie);
      setLicensureRecords(lic.records ?? lic.verifications ?? lic.licenses ?? []);
      setNursysStatus(nursys);
      setRoiRequests(roi.requests ?? []);
      setStaff(staffRes.staff ?? []);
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

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            Regulatory & Credentialing Console · WI DHS 105.17
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100">
            Exclusions (OIG/SAM), RN Licensure & ROI e-Sign
          </h1>
        </div>
        <div className="flex items-center gap-1 rounded-xl bg-[#101820] p-1 text-xs ring-1 ring-slate-400/15">
          {(
            [
              { id: "exclusions", label: "OIG LEIE & SAM.gov" },
              { id: "licensure", label: `RN/LPN Licensure (${licensureRecords.length})` },
              { id: "roi", label: `ROI e-Sign Links (${roiRequests.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3 py-1.5 font-medium transition ${
                tab === t.id ? "bg-sky-500 text-slate-950" : "text-slate-400 hover:text-slate-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "exclusions" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* OIG LEIE Status & Individual Screening */}
          <section className="space-y-4 rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <h2 className="text-sm font-bold text-slate-100">OIG LEIE Federal Exclusion Screening</h2>
              </div>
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-sky-300 hover:bg-slate-700 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncingLeie ? "animate-spin" : ""}`} />
                Sync OIG LEIE CSV
              </button>
            </div>

            {leieStatus && (
              <div className="rounded-xl bg-[#0b1117] p-3 text-[11px] text-slate-300">
                <div>
                  <strong>LEIE Cache Status:</strong> {leieStatus.status || (leieStatus.loaded ? "LOADED" : "READY")} ·{" "}
                  <strong>Records:</strong> {leieStatus.record_count ?? leieStatus.total_records ?? 0}
                </div>
                {leieStatus.note && <p className="mt-1 text-slate-400">{leieStatus.note}</p>}
              </div>
            )}

            <form onSubmit={handleScreenPerson} className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  value={screenFirst}
                  onChange={(e) => setScreenFirst(e.target.value)}
                  placeholder="First Name *"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
                <input
                  required
                  value={screenLast}
                  onChange={(e) => setScreenLast(e.target.value)}
                  placeholder="Last Name *"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <Search className="h-3.5 w-3.5" />
                Run OIG LEIE + SAM.gov Screen
              </button>
            </form>

            {screenResult && (
              <pre className="max-h-64 overflow-auto rounded-xl bg-[#0b1117] p-3 font-mono text-[11px] text-emerald-300">
                {JSON.stringify(screenResult, null, 2)}
              </pre>
            )}
          </section>

          {/* SAM.gov Direct Search */}
          <section className="space-y-4 rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              <h2 className="text-sm font-bold text-slate-100">SAM.gov Federal Debarment Search</h2>
            </div>
            <div className="flex gap-2">
              <input
                value={samQuery}
                onChange={(e) => setSamQuery(e.target.value)}
                placeholder="Search entity or individual name in SAM.gov..."
                className="flex-1 rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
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
                className="rounded-xl bg-sky-500 px-4 py-2 font-semibold text-slate-950 hover:bg-sky-400"
              >
                Query SAM.gov
              </button>
            </div>
            {samResults && (
              <pre className="max-h-72 overflow-auto rounded-xl bg-[#0b1117] p-3 font-mono text-[11px] text-sky-200">
                {JSON.stringify(samResults, null, 2)}
              </pre>
            )}
          </section>
        </div>
      )}

      {tab === "licensure" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <section className="space-y-3 rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs lg:col-span-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BadgeCheck className="h-4 w-4 text-sky-400" />
                <h2 className="text-sm font-bold text-slate-100">
                  RN / LPN Licensure Verification Ledger ({licensureRecords.length})
                </h2>
              </div>
              {nursysStatus && (
                <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[10px] text-slate-300">
                  Nursys: {nursysStatus.status || "CONFIG_CHECK"}
                </span>
              )}
            </div>
            <div className="space-y-2">
              {licensureRecords.length === 0 ? (
                <p className="rounded-xl bg-[#0b1117] p-6 text-center text-slate-500">
                  No licensure verification records yet. Record a WI DSPS / Nursys verification on the right.
                </p>
              ) : (
                licensureRecords.map((rec, idx) => (
                  <div
                    key={rec.id || idx}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0b1117] p-3.5"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => rec.staff_id && openStaffCrm(rec.staff_id)}
                        className="font-semibold text-sky-300 hover:underline"
                      >
                        {rec.staff_name}
                      </button>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {rec.license_type} #{rec.license_number || "N/A"} ({rec.license_state || "WI"}) · Exp:{" "}
                        {rec.expiration_date || "—"}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      {rec.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
            <div className="mb-3 flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-bold text-slate-100">Record License Verification</h2>
            </div>
            <form onSubmit={handleVerifyLicense} className="space-y-2.5">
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
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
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
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
                <input
                  value={licForm.license_number}
                  onChange={(e) => setLicForm((f) => ({ ...f, license_number: e.target.value }))}
                  placeholder="License #"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
              </div>
              <input
                type="date"
                value={licForm.expiration_date}
                onChange={(e) => setLicForm((f) => ({ ...f, expiration_date: e.target.value }))}
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-sky-500 py-2 font-semibold text-slate-950 hover:bg-sky-400"
              >
                Save Verified License
              </button>
            </form>
          </section>
        </div>
      )}

      {tab === "roi" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <section className="space-y-3 rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs lg:col-span-2">
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-bold text-slate-100">
                External Tokenized ROI e-Signature Requests ({roiRequests.length})
              </h2>
            </div>
            <div className="space-y-2">
              {roiRequests.length === 0 ? (
                <p className="rounded-xl bg-[#0b1117] p-6 text-center text-slate-500">
                  No ROI e-Signature links created yet. Generate one on the right.
                </p>
              ) : (
                roiRequests.map((r, idx) => (
                  <div
                    key={r.id || r.token || idx}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0b1117] p-3.5"
                  >
                    <div>
                      <p className="font-semibold text-slate-100">
                        {r.recipient_name} ·{" "}
                        <button
                          type="button"
                          onClick={() => r.client_id && openClientEhr(r.client_id)}
                          className="text-sky-300 hover:underline"
                        >
                          {r.client_id}
                        </button>
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                        {r.form_type} · Token: {String(r.token || "").slice(0, 14)}…
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                          r.status === "SIGNED"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-amber-500/15 text-amber-300"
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
                          className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950"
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
              <div className="rounded-xl border border-sky-500/40 bg-sky-950/20 p-4 space-y-2.5">
                <p className="font-semibold text-sky-300">Complete External ROI Signature ({activeSignToken.slice(0, 12)}…)</p>
                <input
                  value={sigText}
                  onChange={(e) => setSigText(e.target.value)}
                  className="w-full rounded-lg border border-slate-400/20 bg-[#0b1117] px-3 py-2 font-serif italic text-slate-100"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSignRoiToken(activeSignToken)}
                    className="rounded-lg bg-emerald-500 px-3.5 py-1.5 font-semibold text-slate-950"
                  >
                    Seal ROI Signature
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSignToken(null)}
                    className="rounded-lg bg-slate-800 px-3 py-1.5 text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
            <h2 className="mb-3 text-sm font-bold text-slate-100">Generate Tokenized ROI Link</h2>
            <form onSubmit={handleCreateRoi} className="space-y-2.5">
              <select
                value={roiForm.client_id}
                onChange={(e) => setRoiForm((f) => ({ ...f, client_id: e.target.value }))}
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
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
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              />
              <input
                value={roiForm.recipient_email}
                onChange={(e) => setRoiForm((f) => ({ ...f, recipient_email: e.target.value }))}
                placeholder="Recipient Email"
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-sky-500 py-2 font-semibold text-slate-950 hover:bg-sky-400"
              >
                Create Secure ROI e-Sign Link
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
