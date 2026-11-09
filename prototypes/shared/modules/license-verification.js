// Module: Wisconsin DSPS License Verification
// Deep-links to the official Wisconsin Dept. of Safety & Professional Services
// license lookup (license.wi.gov) for a human staff member to search directly,
// plus a manual verification log backed by the real /api/licensure/* endpoints.
//
// Deliberately NOT a scraper/API wrapper: license.wi.gov's robots.txt names
// AI bots (including ClaudeBot/anthropic-ai) under Disallow, and is actively
// behind Cloudflare bot protection. This module never requests it server-side
// or parses its contents programmatically.
//
// An iframe embed was tried first and dropped: confirmed via an archived
// copy of the page's real response headers (2026-10-21 snapshot, fetched via
// the Wayback Machine, not license.wi.gov itself) that the site sends both
// `X-Frame-Options: SAMEORIGIN` and `Content-Security-Policy: frame-ancestors
// 'self'`. That's an unconditional browser-enforced block on being framed by
// any other origin -- not intermittent, not a maybe. An iframe here would
// always render blank, so this module links out instead.

import { icon } from "../icons.js";
import { showToast } from "../api-client.js";

const LOOKUP_URL = "https://license.wi.gov/s/license-lookup";

export default {
  id: "licensure",
  tabId: "licensure",
  label: "License Verification",
  shortLabel: "Wisconsin DSPS RN/LPN license lookup + verification log",
  icon: "shield",
  badge: "WI DSPS",
  category: "Operations & Compliance",

  render(container, ctx = {}) {
    const self = this;
    const ns = (self._state ||= { verifications: [], loading: false, nursysStatus: null });

    const refresh = async () => {
      try {
        const [listRes, nursysRes] = await Promise.all([
          fetch("/api/licensure/"),
          fetch("/api/licensure/nursys/status"),
        ]);
        ns.verifications = listRes.ok ? (await listRes.json()).verifications : [];
        ns.nursysStatus = nursysRes.ok ? await nursysRes.json() : null;
      } catch (err) {
        // Offline/backend-down is a real, expected state in this prototype shell -- don't crash the module.
        ns.verifications = ns.verifications || [];
      }
      paint();
    };

    const paint = () => {
      const rows = ns.verifications
        .map(
          (v) => `
        <tr>
          <td>${v.staff_name}</td>
          <td>${v.license_type}${v.license_number ? " · " + v.license_number : ""}</td>
          <td>${v.license_state}</td>
          <td><span class="nr-lic-badge nr-lic-${(v.status || "").toLowerCase()}">${v.status}</span></td>
          <td>${v.verified_by || "—"}</td>
          <td>${v.verified_at ? new Date(v.verified_at).toLocaleDateString() : "—"}</td>
        </tr>`
        )
        .join("");

      container.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:16px;width:100%;max-width:1200px;margin:0 auto">
          <nord-card padding="m" style="border:1px solid var(--nord4,#d8dee9);border-top:4px solid #5e81ac">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap">
              <div>
                <h2 style="margin:0 0 4px">Wisconsin DSPS License Verification</h2>
                <p style="margin:0;color:var(--nord3,#4c566a);font-size:.9rem;max-width:640px">
                  license.wi.gov sends <code>X-Frame-Options: SAMEORIGIN</code> and a matching
                  <code>frame-ancestors 'self'</code> policy — confirmed against the site's own
                  response headers, so it cannot be embedded here. Open it directly, search, then
                  log what you find below.
                </p>
              </div>
              <a href="${LOOKUP_URL}" target="_blank" rel="noopener noreferrer"
                 style="white-space:nowrap;font-weight:700;color:#fff;background:#5e81ac;text-decoration:none;border-radius:8px;padding:12px 20px;font-size:.95rem">
                Open Wisconsin License Lookup ↗
              </a>
            </div>
          </nord-card>

          <nord-card padding="m" style="border:1px solid var(--nord4,#d8dee9)">
            <h3 style="margin:0 0 10px">Log a verification result</h3>
            <form id="nr-lic-form" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;align-items:end">
              <label style="display:flex;flex-direction:column;gap:4px;font-size:.82rem">
                Staff name
                <input name="staff_name" required style="padding:8px;border:1px solid var(--nord4,#d8dee9);border-radius:6px" />
              </label>
              <label style="display:flex;flex-direction:column;gap:4px;font-size:.82rem">
                License type
                <select name="license_type" style="padding:8px;border:1px solid var(--nord4,#d8dee9);border-radius:6px">
                  <option>RN</option><option>LPN</option><option>CNA</option><option>Other</option>
                </select>
              </label>
              <label style="display:flex;flex-direction:column;gap:4px;font-size:.82rem">
                License number
                <input name="license_number" style="padding:8px;border:1px solid var(--nord4,#d8dee9);border-radius:6px" />
              </label>
              <label style="display:flex;flex-direction:column;gap:4px;font-size:.82rem">
                Status found
                <select name="status" style="padding:8px;border:1px solid var(--nord4,#d8dee9);border-radius:6px">
                  <option>ACTIVE</option><option>EXPIRED</option><option>NOT_FOUND</option><option>SUSPENDED</option>
                </select>
              </label>
              <label style="display:flex;flex-direction:column;gap:4px;font-size:.82rem">
                Verified by
                <input name="verified_by" required style="padding:8px;border:1px solid var(--nord4,#d8dee9);border-radius:6px" />
              </label>
              <button type="submit" style="padding:9px 16px;border:none;border-radius:6px;background:#5e81ac;color:#fff;font-weight:600;cursor:pointer">
                Save record
              </button>
            </form>
          </nord-card>

          <nord-card padding="m" style="border:1px solid var(--nord4,#d8dee9)">
            <h3 style="margin:0 0 10px">Verification log</h3>
            ${ns.verifications.length === 0
              ? `<p style="color:var(--nord3,#4c566a);font-size:.88rem">No records yet. Nothing in this app claims a license is verified until someone actually checks it here.</p>`
              : `<table style="width:100%;border-collapse:collapse;font-size:.85rem">
                  <thead><tr style="text-align:left;border-bottom:2px solid var(--nord4,#d8dee9)">
                    <th style="padding:6px">Staff</th><th style="padding:6px">License</th><th style="padding:6px">State</th>
                    <th style="padding:6px">Status</th><th style="padding:6px">Verified by</th><th style="padding:6px">Date</th>
                  </tr></thead>
                  <tbody>${rows}</tbody>
                </table>`}
          </nord-card>

          ${ns.nursysStatus ? `
          <nord-card padding="m" style="border:1px solid var(--nord4,#d8dee9);background:#f7f9fb">
            <strong style="font-size:.85rem">Nursys e-Notify API:</strong>
            <span style="font-size:.85rem;color:var(--nord3,#4c566a)"> ${ns.nursysStatus.status} — ${ns.nursysStatus.detail || ""}</span>
          </nord-card>` : ""}
        </div>

        <style>
          .nr-lic-badge{padding:2px 8px;border-radius:999px;font-size:.75rem;font-weight:600}
          .nr-lic-active{background:#e3efe2;color:#3f7a4e}
          .nr-lic-expired{background:#f6ecd4;color:#a4720f}
          .nr-lic-not_found{background:#f5e1dc;color:#a0402f}
          .nr-lic-suspended{background:#f5e1dc;color:#a0402f}
        </style>
      `;

      const form = container.querySelector("#nr-lic-form");
      if (form) {
        form.onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          const payload = Object.fromEntries(fd.entries());
          try {
            const res = await fetch("/api/licensure/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            showToast(`Logged ${payload.status} for ${payload.staff_name}`, "success");
            form.reset();
            await refresh();
          } catch (err) {
            showToast(`Could not save verification: ${err.message}`, "error");
          }
        };
      }
    };

    paint();
    refresh();
  },
};
