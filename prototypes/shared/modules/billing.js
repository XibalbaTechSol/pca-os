// Module: Billing — Claims & Revenue Cycle
// Fully rewritten to call the real backend. The previous version was a
// disconnected mock: local-only state (b.claims, b.scrubberGates,
// b.generatedBatches) that never reached /api/billing/* at all, with
// hardcoded "100% passed, 0.0% denial rate" banners regardless of any real
// claim. This version reads and writes real data end-to-end:
//   GET  /api/billing/kpis
//   GET  /api/billing/billable-shifts
//   GET  /api/billing/claims
//   POST /api/billing/claims              (from selected real EVV shifts)
//   POST /api/billing/claims/{id}/scrub
//   POST /api/billing/claims/{id}/submit  (real Claim.MD transmission)
//   GET  /api/billing/claims/{id}/raw     (real X12 837P + Claim.MD XML)

import { icon } from "../icons.js";
import { showToast } from "../api-client.js";

async function fetchJson(url, opts) {
  const res = await fetch(url, opts);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(body?.detail || `HTTP ${res.status}`), { body });
  return body;
}

const STATUS_COLORS = {
  DRAFT: "#64748b", SUBMITTED: "#16a34a", SUBMISSION_FAILED: "#dc2626",
  PASSED: "#16a34a", FAILED: "#dc2626", INCOMPLETE: "#d97706", UNSCRUBBED: "#64748b",
  NOT_CONFIGURED: "#64748b", NOT_APPLICABLE: "#94a3b8",
};
function pill(text, bg) {
  return `<span style="display:inline-flex;align-items:center;padding:2px 9px;border-radius:999px;font-size:.68rem;font-weight:700;color:#fff;background:${STATUS_COLORS[text] || "#64748b"}">${text}</span>`;
}

function xmlBlock(label, text) {
  if (!text) return `<div class="muted" style="font-size:.78rem;padding:6px 0">${label}: not available yet.</div>`;
  return `
    <div style="margin-top:6px">
      <div class="muted" style="font-size:.68rem;text-transform:uppercase;letter-spacing:.04em;font-weight:700;margin-bottom:4px">${label}</div>
      <pre style="background:#0f172a;color:#bae6fd;padding:10px;border-radius:8px;font-size:.7rem;line-height:1.5;overflow-x:auto;white-space:pre-wrap;word-break:break-all;margin:0">${text.replace(/</g, "&lt;")}</pre>
    </div>`;
}

export default {
  id: "billing",
  tabId: "billing",
  label: "Billing & Claims",
  shortLabel: "Real X12 837P claims, built from completed EVV visits",
  icon: "dollar",
  badge: "Claims",
  category: "Operations & Compliance",

  render(container, ctx = {}) {
    const self = this;
    const ns = (self._state ||= {
      kpis: null, shifts: [], claims: [],
      selectedShiftIds: new Set(), expanded: {}, loading: true, clientFilter: "",
    });

    const refresh = async () => {
      ns.loading = true;
      paint();
      try {
        const [kpis, shiftsRes, claimsRes] = await Promise.all([
          fetchJson("/api/billing/kpis"),
          fetchJson("/api/billing/billable-shifts"),
          fetchJson("/api/billing/claims"),
        ]);
        ns.kpis = kpis;
        ns.shifts = shiftsRes.shifts || [];
        ns.claims = claimsRes.claims || [];
      } catch (err) {
        showToast(`Could not load billing data: ${err.message}`, "error");
      }
      ns.loading = false;
      paint();
    };

    const createClaimFromSelection = async () => {
      const ids = [...ns.selectedShiftIds];
      if (ids.length === 0) return;
      const shifts = ns.shifts.filter((s) => ids.includes(s.id));
      const clientIds = new Set(shifts.map((s) => s.client_id));
      if (clientIds.size > 1) {
        showToast("Selected visits span more than one client — select visits for a single client only.", "error");
        return;
      }
      try {
        const clients = await fetchJson("/api/crm/clients");
        const client = (clients.clients || []).find((c) => c.id === shifts[0].client_id);
        const payers = await fetchJson("/api/crm/payer-contracts");
        const payer = (payers.payer_contracts || []).find((p) => p.code === client?.payer_id);
        const result = await fetchJson("/api/billing/claims", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            client_id: shifts[0].client_id,
            payer_id: client?.payer_id || "FWD-T19",
            evv_shift_ids: ids,
            rate: payer?.unit_rate || 5.84,
          }),
        });
        showToast(`Claim ${result.claim_number} created: ${result.units} units, $${result.billed_amount}`, "success");
        ns.selectedShiftIds.clear();
        await refresh();
      } catch (err) {
        showToast(`Could not create claim: ${err.message}`, "error");
      }
    };

    const scrubClaim = async (claimId) => {
      try {
        const result = await fetchJson(`/api/billing/claims/${claimId}/scrub`, { method: "POST" });
        showToast(`Scrub result: ${result.status}`, result.status === "PASSED" ? "success" : "info");
        await refresh();
      } catch (err) {
        showToast(`Scrub failed: ${err.message}`, "error");
      }
    };

    const submitClaim = async (claimId) => {
      try {
        const result = await fetchJson(`/api/billing/claims/${claimId}/submit`, { method: "POST" });
        if (result.status === "NOT_CONFIGURED") showToast(`Claim.MD not configured: ${result.detail}`, "error");
        else showToast(`Claim.MD submission: ${result.status}`, result.status === "SUBMITTED" ? "success" : "error");
        await refresh();
      } catch (err) {
        showToast(`Submission failed: ${err.message}`, "error");
      }
    };

    const toggleRaw = async (claimId) => {
      if (ns.expanded[claimId]) { delete ns.expanded[claimId]; paint(); return; }
      try {
        ns.expanded[claimId] = await fetchJson(`/api/billing/claims/${claimId}/raw`);
      } catch (err) {
        showToast(`Could not load raw documents: ${err.message}`, "error");
      }
      paint();
    };

    const kpiTile = (label, value, sub) => `
      <div style="flex:1;min-width:140px;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:14px">
        <div class="muted" style="font-size:.68rem;text-transform:uppercase;letter-spacing:.04em;font-weight:700">${label}</div>
        <div style="font-size:1.5rem;font-weight:800;color:#0f172a;margin-top:2px">${value}</div>
        ${sub ? `<div class="muted" style="font-size:.7rem;margin-top:2px">${sub}</div>` : ""}
      </div>`;

    const paint = () => {
      const k = ns.kpis || {};
      const visibleShifts = ns.clientFilter
        ? ns.shifts.filter((s) => s.client_name.toLowerCase().includes(ns.clientFilter.toLowerCase()))
        : ns.shifts;
      const selectedCount = ns.selectedShiftIds.size;

      container.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:16px;width:100%;max-width:1280px;margin:0 auto">
          <nord-card padding="m" style="border:1px solid #cbd5e1;border-top:4px solid #5e81ac">
            <div class="row between" style="align-items:flex-start;flex-wrap:wrap;gap:10px">
              <div>
                <h2 style="margin:0 0 4px">Billing &amp; Claims</h2>
                <p class="muted" style="margin:0;font-size:.85rem">Every claim here is built from real, completed EVV visits — units can't be billed for time nobody verifiably worked.</p>
              </div>
              <button type="button" id="nr-bill-refresh" style="padding:7px 14px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;font-size:.78rem;font-weight:600;cursor:pointer">${icon("spark") || ""} Refresh</button>
            </div>
          </nord-card>

          <div style="display:flex;gap:12px;flex-wrap:wrap">
            ${kpiTile("Total Billed", `$${(k.total_billed_amount ?? 0).toLocaleString()}`)}
            ${kpiTile("Total Paid", `$${(k.total_paid_amount ?? 0).toLocaleString()}`)}
            ${kpiTile("Claims", k.total_claims_count ?? 0)}
            ${kpiTile("Clean Claim Rate", k.clean_claim_first_pass_pct == null ? "—" : `${k.clean_claim_first_pass_pct}%`, k.clean_claim_pct_note)}
            ${kpiTile("Days in A/R", k.average_days_in_ar ?? "—", k.average_days_in_ar === "NOT_TRACKED" ? "no payment-posting data yet" : "")}
          </div>

          <nord-card padding="m" style="border:1px solid #cbd5e1">
            <div class="row between" style="align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
              <h3 style="margin:0;font-size:1rem">Billable Visits <span class="muted" style="font-weight:500">(${visibleShifts.length} unbilled)</span></h3>
              <div class="row" style="gap:8px">
                <input id="nr-bill-client-filter" placeholder="Filter by client…" value="${ns.clientFilter}" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:.78rem" />
                <button type="button" id="nr-bill-create-claim" ${selectedCount === 0 ? "disabled" : ""} style="padding:7px 16px;background:${selectedCount ? "#16a34a" : "#cbd5e1"};color:#fff;border:none;border-radius:6px;font-size:.8rem;font-weight:700;cursor:${selectedCount ? "pointer" : "not-allowed"}">
                  Create Claim ${selectedCount ? `(${selectedCount} visits)` : ""}
                </button>
              </div>
            </div>
            ${ns.loading ? `<p class="muted" style="font-size:.85rem">Loading…</p>` :
              visibleShifts.length === 0 ? `<p class="muted" style="font-size:.85rem">No unbilled completed visits.</p>` :
              `<table style="width:100%;border-collapse:collapse;font-size:.82rem">
                <thead><tr style="text-align:left;border-bottom:2px solid #e2e8f0">
                  <th style="padding:6px;width:28px"></th><th style="padding:6px">Client</th><th style="padding:6px">Date</th>
                  <th style="padding:6px">Caregiver</th><th style="padding:6px">Units</th><th style="padding:6px">Geofence</th>
                </tr></thead>
                <tbody>
                  ${visibleShifts.map((s) => `
                    <tr style="border-bottom:1px solid #f1f5f9">
                      <td style="padding:6px"><input type="checkbox" class="nr-bill-shift-check" data-id="${s.id}" ${ns.selectedShiftIds.has(s.id) ? "checked" : ""} /></td>
                      <td style="padding:6px;font-weight:600">${s.client_name}</td>
                      <td style="padding:6px">${(s.start_time || "").slice(0, 10)}</td>
                      <td style="padding:6px">${s.caregiver_name}</td>
                      <td style="padding:6px">${s.units}</td>
                      <td style="padding:6px">${s.geofence_status === "IN_GEOFENCE" ? pill("PASSED", "PASSED") : s.geofence_status?.startsWith("UNVERIFIABLE") ? pill("INCOMPLETE", "INCOMPLETE") : pill("FAILED", "FAILED")}</td>
                    </tr>`).join("")}
                </tbody>
              </table>`}
          </nord-card>

          <nord-card padding="m" style="border:1px solid #cbd5e1">
            <h3 style="margin:0 0 10px;font-size:1rem">Claims (${ns.claims.length})</h3>
            ${ns.claims.length === 0 ? `<p class="muted" style="font-size:.85rem">No claims yet. Select visits above to create one.</p>` : ""}
            ${ns.claims.map((c) => `
              <div style="border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin-bottom:10px">
                <div class="row between" style="align-items:center;flex-wrap:wrap;gap:8px">
                  <div>
                    <strong>${c.claim_number}</strong> · ${c.client_name}
                    <span class="muted" style="font-size:.78rem"> · ${c.units} units · $${c.billed_amount} · ${(c.service_date || "")}</span>
                  </div>
                  <div class="row" style="gap:6px;align-items:center;flex-wrap:wrap">
                    ${pill(c.status, c.status)}
                    ${pill(c.scrub_status, c.scrub_status)}
                    <button type="button" class="nr-bill-scrub" data-id="${c.id}" style="padding:5px 10px;font-size:.72rem;border:1px solid #cbd5e1;border-radius:5px;background:#fff;cursor:pointer">Scrub</button>
                    <button type="button" class="nr-bill-submit" data-id="${c.id}" style="padding:5px 10px;font-size:.72rem;border:1px solid #16a34a;border-radius:5px;background:#f0fdf4;color:#166534;cursor:pointer">Submit to Claim.MD</button>
                    <button type="button" class="nr-bill-raw" data-id="${c.id}" style="padding:5px 10px;font-size:.72rem;border:1px solid #cbd5e1;border-radius:5px;background:#fff;cursor:pointer">${ns.expanded[c.id] ? "Hide" : "View"} X12/XML</button>
                  </div>
                </div>
                ${ns.expanded[c.id] ? `${xmlBlock("X12 837P (sent)", ns.expanded[c.id].edi_837p)}${xmlBlock("Claim.MD response", ns.expanded[c.id].claim_md_raw_response)}` : ""}
              </div>`).join("")}
          </nord-card>
        </div>
      `;

      container.querySelector("#nr-bill-refresh")?.addEventListener("click", refresh);
      container.querySelector("#nr-bill-client-filter")?.addEventListener("input", (e) => { ns.clientFilter = e.target.value; paint(); });
      container.querySelector("#nr-bill-create-claim")?.addEventListener("click", createClaimFromSelection);
      container.querySelectorAll(".nr-bill-shift-check").forEach((cb) => {
        cb.addEventListener("change", (e) => {
          const id = e.target.getAttribute("data-id");
          if (e.target.checked) ns.selectedShiftIds.add(id); else ns.selectedShiftIds.delete(id);
          paint();
        });
      });
      container.querySelectorAll(".nr-bill-scrub").forEach((b) => b.addEventListener("click", () => scrubClaim(b.getAttribute("data-id"))));
      container.querySelectorAll(".nr-bill-submit").forEach((b) => b.addEventListener("click", () => submitClaim(b.getAttribute("data-id"))));
      container.querySelectorAll(".nr-bill-raw").forEach((b) => b.addEventListener("click", () => toggleRaw(b.getAttribute("data-id"))));
    };

    paint();
    refresh();
  },
};
