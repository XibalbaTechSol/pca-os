// Module: Eligibility — Real-Time 270/271 Verification
// New module, built against the real backend:
//   GET  /api/referrals
//   POST /api/referrals/{id}/verify-271   (real X12 270 sent, real Claim.MD
//        271 response -- replaced what was previously a hardcoded
//        "VERIFIED · Title XIX Active" string for every referral)
//   GET  /api/referrals/{id}/x12           (raw X12 271 for review)

import { icon } from "../icons.js";
import { showToast } from "../api-client.js";

async function fetchJson(url, opts) {
  const res = await fetch(url, opts);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(body?.detail || `HTTP ${res.status}`), { body });
  return body;
}

function statusTone(status) {
  if (!status) return { bg: "#f1f5f9", fg: "#475569", label: "NOT CHECKED" };
  if (/^VERIFIED · Active/.test(status)) return { bg: "#dcfce7", fg: "#166534", label: "ACTIVE" };
  if (/INACTIVE/.test(status)) return { bg: "#fee2e2", fg: "#991b1b", label: "INACTIVE" };
  if (/unclear/i.test(status)) return { bg: "#fef3c7", fg: "#92400e", label: "UNCLEAR" };
  if (/NOT_VERIFIED|VERIFICATION_FAILED/.test(status)) return { bg: "#fee2e2", fg: "#991b1b", label: "NOT VERIFIED" };
  if (/Pending/.test(status)) return { bg: "#f1f5f9", fg: "#475569", label: "NOT CHECKED" };
  return { bg: "#f1f5f9", fg: "#475569", label: status.slice(0, 24) };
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
  id: "eligibility",
  tabId: "eligibility",
  label: "Eligibility",
  shortLabel: "Real-time X12 270/271 Medicaid eligibility verification",
  icon: "shield",
  badge: "270/271",
  category: "Operations & Compliance",

  render(container, ctx = {}) {
    const self = this;
    const ns = (self._state ||= { referrals: [], loading: true, expanded: {}, checking: {}, search: "" });

    const refresh = async () => {
      ns.loading = true;
      paint();
      try {
        ns.referrals = (await fetchJson("/api/referrals")).referrals || [];
      } catch (err) {
        showToast(`Could not load referrals: ${err.message}`, "error");
      }
      ns.loading = false;
      paint();
    };

    const runCheck = async (id) => {
      ns.checking[id] = true;
      paint();
      try {
        const result = await fetchJson(`/api/referrals/${id}/verify-271`, { method: "POST" });
        const tone = statusTone(result.eligibility);
        showToast(`${tone.label}: ${result.eligibility}`, tone.label === "ACTIVE" ? "success" : "info");
      } catch (err) {
        showToast(`Check failed: ${err.message}`, "error");
      }
      delete ns.checking[id];
      await refresh();
    };

    const toggleX12 = async (id) => {
      if (ns.expanded[id]) { delete ns.expanded[id]; paint(); return; }
      try {
        ns.expanded[id] = await fetchJson(`/api/referrals/${id}/x12`);
      } catch (err) {
        showToast(`Could not load X12: ${err.message}`, "error");
      }
      paint();
    };

    const paint = () => {
      const filtered = ns.search
        ? ns.referrals.filter((r) => r.name.toLowerCase().includes(ns.search.toLowerCase()))
        : ns.referrals;

      const activeCount = ns.referrals.filter((r) => statusTone(r.insurance_271_status).label === "ACTIVE").length;
      const notCheckedCount = ns.referrals.filter((r) => statusTone(r.insurance_271_status).label === "NOT CHECKED").length;
      const issueCount = ns.referrals.length - activeCount - notCheckedCount;

      const tile = (label, value, bg, fg) => `
        <div style="flex:1;min-width:140px;background:${bg};border-radius:10px;padding:14px">
          <div style="font-size:.68rem;text-transform:uppercase;letter-spacing:.04em;font-weight:700;color:${fg};opacity:.8">${label}</div>
          <div style="font-size:1.6rem;font-weight:800;color:${fg};margin-top:2px">${value}</div>
        </div>`;

      container.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:16px;width:100%;max-width:1200px;margin:0 auto">
          <nord-card padding="m" style="border:1px solid #cbd5e1;border-top:4px solid #5e81ac">
            <div class="row between" style="align-items:flex-start;flex-wrap:wrap;gap:10px">
              <div>
                <h2 style="margin:0 0 4px">Eligibility</h2>
                <p class="muted" style="margin:0;font-size:.85rem">Real-time X12 270/271 Medicaid eligibility checks via Claim.MD — every result here reflects an actual transaction, not a cached assumption.</p>
              </div>
              <input id="nr-elig-search" placeholder="Search by name…" value="${ns.search}" style="padding:7px 12px;border:1px solid #cbd5e1;border-radius:6px;font-size:.8rem" />
            </div>
          </nord-card>

          <div style="display:flex;gap:12px;flex-wrap:wrap">
            ${tile("Active Coverage", activeCount, "#dcfce7", "#166534")}
            ${tile("Needs Attention", issueCount, "#fee2e2", "#991b1b")}
            ${tile("Not Yet Checked", notCheckedCount, "#f1f5f9", "#475569")}
          </div>

          <nord-card padding="m" style="border:1px solid #cbd5e1">
            ${ns.loading ? `<p class="muted" style="font-size:.85rem">Loading…</p>` :
              filtered.length === 0 ? `<p class="muted" style="font-size:.85rem">No referrals match.</p>` : ""}
            ${filtered.map((r) => {
              const tone = statusTone(r.insurance_271_status);
              return `
              <div style="border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin-bottom:10px">
                <div class="row between" style="align-items:center;flex-wrap:wrap;gap:8px">
                  <div>
                    <strong>${r.name}</strong>
                    <span class="muted" style="font-size:.78rem"> · Medicaid ID ${r.medicaid_id || "—"} · DOB ${r.dob || "—"}</span>
                    <div class="muted" style="font-size:.76rem;margin-top:2px">${r.insurance_271_status || "Never checked"}</div>
                  </div>
                  <div class="row" style="gap:6px;align-items:center;flex-wrap:wrap">
                    <span style="display:inline-flex;align-items:center;padding:3px 10px;border-radius:999px;font-size:.7rem;font-weight:700;background:${tone.bg};color:${tone.fg}">${tone.label}</span>
                    <button type="button" class="nr-elig-run" data-id="${r.id}" ${ns.checking[r.id] ? "disabled" : ""} style="padding:6px 12px;background:#5e81ac;color:#fff;border:none;border-radius:6px;font-size:.76rem;font-weight:700;cursor:pointer">
                      ${ns.checking[r.id] ? "Checking…" : "Run Eligibility Check"}
                    </button>
                    <button type="button" class="nr-elig-x12" data-id="${r.id}" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;font-size:.76rem;cursor:pointer">${ns.expanded[r.id] ? "Hide" : "View"} X12 271</button>
                  </div>
                </div>
                ${ns.expanded[r.id] ? xmlBlock("X12 271 (raw response)", ns.expanded[r.id].x12_271_raw) : ""}
              </div>`;
            }).join("")}
          </nord-card>
        </div>
      `;

      container.querySelector("#nr-elig-search")?.addEventListener("input", (e) => { ns.search = e.target.value; paint(); });
      container.querySelectorAll(".nr-elig-run").forEach((b) => b.addEventListener("click", () => runCheck(b.getAttribute("data-id"))));
      container.querySelectorAll(".nr-elig-x12").forEach((b) => b.addEventListener("click", () => toggleX12(b.getAttribute("data-id"))));
    };

    paint();
    refresh();
  },
};
