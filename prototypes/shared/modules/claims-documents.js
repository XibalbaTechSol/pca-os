// Module: Claims & Eligibility Documents Viewer
// Real-data viewer for the raw X12 837P claims, X12 270/271 eligibility
// exchanges, and Claim.MD XML acknowledgments -- built because billing.js
// is still a fully disconnected mock (local-only state, never calls the
// real backend). This module reads real data from /api/billing/claims,
// /api/billing/claims/{id}/raw, /api/referrals, and /api/referrals/{id}/x12.
//
// Not a replacement for billing.js's Claims Ledger UI -- that's a separate,
// larger rewrite (the whole module needs to switch from local mock state to
// the real backend). This is the focused "view claim forms and xml" surface
// requested directly.

import { icon } from "../icons.js";
import { showToast } from "../api-client.js";

async function fetchJson(url, opts) {
  const res = await fetch(url, opts);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(body?.detail || `HTTP ${res.status}`), { body });
  return body;
}

function xmlBlock(label, text) {
  if (!text) return `<div class="muted" style="font-size:.8rem;padding:10px">${label}: not available yet.</div>`;
  return `
    <div style="margin-top:8px">
      <div class="muted" style="font-size:.72rem;text-transform:uppercase;letter-spacing:.04em;font-weight:700;margin-bottom:4px">${label}</div>
      <pre style="background:#0f172a;color:#bae6fd;padding:12px;border-radius:8px;font-size:.72rem;line-height:1.5;overflow-x:auto;white-space:pre-wrap;word-break:break-all;margin:0">${text.replace(/</g, "&lt;")}</pre>
    </div>`;
}

export default {
  id: "claims-documents",
  tabId: "claims-documents",
  label: "Claim Forms & XML",
  shortLabel: "Real X12 837P/270/271 and Claim.MD XML, raw",
  icon: "doc",
  badge: "Real Docs",
  category: "Operations & Compliance",

  render(container, ctx = {}) {
    const self = this;
    const ns = (self._state ||= { claims: [], referrals: [], expanded: {}, claimMdStatus: null });

    const refresh = async () => {
      try {
        const [claimsRes, referralsRes] = await Promise.all([
          fetchJson("/api/billing/claims"),
          fetchJson("/api/referrals"),
        ]);
        ns.claims = claimsRes.claims || [];
        ns.referrals = (referralsRes.referrals || []).filter(
          (r) => r.insurance_271_status && r.insurance_271_status !== "Pending 270/271 Run"
        );
      } catch (err) {
        showToast(`Could not load documents: ${err.message}`, "error");
      }
      paint();
    };

    const loadRaw = async (claimId) => {
      try {
        const raw = await fetchJson(`/api/billing/claims/${claimId}/raw`);
        ns.expanded[claimId] = raw;
      } catch (err) {
        showToast(`Could not load raw documents: ${err.message}`, "error");
      }
      paint();
    };

    const loadX12 = async (referralId) => {
      try {
        const raw = await fetchJson(`/api/referrals/${referralId}/x12`);
        ns.expanded[referralId] = raw;
      } catch (err) {
        showToast(`Could not load X12: ${err.message}`, "error");
      }
      paint();
    };

    const submitClaim = async (claimId) => {
      try {
        const result = await fetchJson(`/api/billing/claims/${claimId}/submit`, { method: "POST" });
        if (result.status === "NOT_CONFIGURED") {
          showToast(`Claim.MD not configured: ${result.detail}`, "error");
        } else {
          showToast(`Claim.MD submission: ${result.status}`, result.status === "SUBMITTED" ? "success" : "error");
        }
        await loadRaw(claimId);
        await refresh();
      } catch (err) {
        showToast(`Submission failed: ${err.message}`, "error");
      }
    };

    const paint = () => {
      container.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:16px;width:100%;max-width:1200px;margin:0 auto">
          <nord-card padding="m" style="border:1px solid #cbd5e1;border-top:4px solid #0284c7">
            <h2 style="margin:0 0 4px">Claim Forms &amp; XML</h2>
            <p class="muted" style="margin:0;font-size:.85rem">
              The real documents actually sent and received -- X12 837P claims, X12 270/271 eligibility
              exchanges, and Claim.MD's raw XML acknowledgments. Not a summary: the literal text that
              crosses the wire.
            </p>
          </nord-card>

          <nord-card padding="m" style="border:1px solid #cbd5e1">
            <h3 style="margin:0 0 10px">Claims (${ns.claims.length})</h3>
            ${ns.claims.length === 0 ? `<p class="muted" style="font-size:.85rem">No claims yet. Create one from real EVV shifts via POST /api/billing/claims.</p>` : ""}
            ${ns.claims.map((c) => `
              <div style="border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin-bottom:10px">
                <div class="row between" style="align-items:center;flex-wrap:wrap;gap:8px">
                  <div>
                    <strong>${c.claim_number}</strong> · ${c.client_name}
                    <span class="muted" style="font-size:.78rem"> · ${c.units} units · $${c.billed_amount}</span>
                  </div>
                  <div class="row" style="gap:6px">
                    <span class="chip ${c.status === 'SUBMITTED' ? 'success' : 'info'}" style="font-size:.7rem">${c.status}</span>
                    <button type="button" class="nr-view-claim-raw" data-id="${c.id}" style="padding:5px 10px;font-size:.72rem;border:1px solid #cbd5e1;border-radius:5px;background:#fff;cursor:pointer">View X12/XML</button>
                    <button type="button" class="nr-submit-claim" data-id="${c.id}" style="padding:5px 10px;font-size:.72rem;border:1px solid #16a34a;border-radius:5px;background:#f0fdf4;color:#166534;cursor:pointer">Submit to Claim.MD</button>
                  </div>
                </div>
                ${ns.expanded[c.id] ? `
                  ${xmlBlock("X12 837P (sent)", ns.expanded[c.id].edi_837p)}
                  ${xmlBlock("Claim.MD raw response", ns.expanded[c.id].claim_md_raw_response)}
                ` : ""}
              </div>
            `).join("")}
          </nord-card>

          <nord-card padding="m" style="border:1px solid #cbd5e1">
            <h3 style="margin:0 0 10px">Referrals with an eligibility check on file (${ns.referrals.length})</h3>
            ${ns.referrals.length === 0 ? `<p class="muted" style="font-size:.85rem">No referral has run verify-271 yet.</p>` : ""}
            ${ns.referrals.map((r) => `
              <div style="border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin-bottom:10px">
                <div class="row between" style="align-items:center;flex-wrap:wrap;gap:8px">
                  <div>
                    <strong>${r.name}</strong>
                    <span class="muted" style="font-size:.78rem"> · ${r.insurance_271_status}</span>
                  </div>
                  <button type="button" class="nr-view-referral-x12" data-id="${r.id}" style="padding:5px 10px;font-size:.72rem;border:1px solid #cbd5e1;border-radius:5px;background:#fff;cursor:pointer">View X12 271</button>
                </div>
                ${ns.expanded[r.id] ? xmlBlock("X12 271 (raw response)", ns.expanded[r.id].x12_271_raw) : ""}
              </div>
            `).join("")}
          </nord-card>
        </div>
      `;

      container.querySelectorAll(".nr-view-claim-raw").forEach((btn) => {
        btn.onclick = () => loadRaw(btn.getAttribute("data-id"));
      });
      container.querySelectorAll(".nr-submit-claim").forEach((btn) => {
        btn.onclick = () => submitClaim(btn.getAttribute("data-id"));
      });
      container.querySelectorAll(".nr-view-referral-x12").forEach((btn) => {
        btn.onclick = () => loadX12(btn.getAttribute("data-id"));
      });
    };

    paint();
    refresh();
  },
};
