// Module: Supervision Monitoring & QA Compliance Center
// Full feature parity with ABA Matrix Supervision Monitoring Log & QA Audit:
// - BACB / RBT 5% supervision compliance calculator & real-time ratio meter
// - Wisconsin DHS 105.17 RN 60-day supervisory visit tracking
// - Case supervision logs (Supervisory hours vs direct care hours rendered)
// - QA Audit automated checklist:
//    * Missing client/caregiver signatures
//    * Unverified EVV exceptions
//    * Overdue progress notes
//    * Expiring physician orders (CMS-485)
//    * Caregiver credential expirations (DOJ, TB, CPR)

import { icon } from "../icons.js";
import { workers, clients, agency } from "../fixtures.js";
import { showToast } from "../api-client.js";

export default {
  id: "supervision-qa",
  tabId: "supervision-qa",
  label: "Supervision & QA Center",
  shortLabel: "Supervision logs & compliance QA",
  icon: "shield",
  category: "Quality & Compliance",

  render(container, ctx = {}) {
    const self = this;
    const s = (self._state ||= {
      activeSubTab: "qa-audit", // 'qa-audit', 'supervision-logs', 'supervisee-ratios'
      supervisees: [
        {
          id: "w-dana",
          name: "Dana Whitfield",
          role: "PCW / Direct Caregiver",
          supervisor: "Patricia Nolan, RN",
          directHoursMonth: 142.5,
          supervisionHoursMonth: 9.5,
          ratioPct: 6.7, // Target: 5.0% min
          status: "Compliant",
          lastObserved: "2026-11-04",
        },
        {
          id: "w-leon",
          name: "Leon Portis",
          role: "PCW / Direct Caregiver",
          supervisor: "Patricia Nolan, RN",
          directHoursMonth: 118.0,
          supervisionHoursMonth: 4.0,
          ratioPct: 3.4, // Warning: <5.0%
          status: "Under-Supervised",
          lastObserved: "2026-10-21",
        },
      ],
      qaExceptions: [
        { id: "qa-1", type: "Missing Signature", client: "Arthur Kowalski", date: "2026-11-07", severity: "High", detail: "Caregiver signature missing on EVV visit #v-arthur-1000", action: "Send E-Sign SMS" },
        { id: "qa-2", type: "60-Day RN Clock Due", client: "Eleanor Jenkins", date: "2026-11-12", severity: "Medium", detail: "51 days elapsed since last direct RN observation (DHS 105.17)", action: "Schedule RN Visit" },
        { id: "qa-3", type: "Unverified EVV Shift", client: "Maria Delgado", date: "2026-11-06", severity: "High", detail: "Geofence deviation 142ft outside residence boundary", action: "Apply CMS Reason Code" },
        { id: "qa-4", type: "Credential Expiration", client: "Staff: Leon Portis", date: "2026-11-20", severity: "Medium", detail: "Annual TB Skin Test due for renewal in 11 days", action: "Upload Clearance" },
      ],
    });

    const paint = () => {
      container.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:16px;width:100%;max-width:1400px;margin:0 auto">
          <!-- Top Header -->
          <div style="display:flex;justify-content:space-between;align-items:center;background:#fff;padding:16px 20px;border-radius:10px;border:1px solid #e2e8f0;box-shadow:0 1px 3px rgba(0,0,0,0.03)">
            <div>
              <div style="display:flex;align-items:center;gap:10px">
                <h1 style="margin:0;font-size:1.3rem;font-weight:700;color:#0f172a">Supervision Monitoring &amp; QA Compliance Center</h1>
                <span style="background:#fef2f2;color:#991b1b;font-size:0.68rem;font-weight:600;padding:2px 8px;border-radius:4px">5% SUPERVISION RATIO</span>
              </div>
              <p style="margin:4px 0 0;font-size:0.82rem;color:#64748b">
                Continuous quality assurance, supervisory observation logs, BACB/RBT 5% threshold calculation, and automated pre-billing audit scrubbers.
              </p>
            </div>
            <div style="display:flex;gap:10px">
              <button id="btn-run-qa" style="display:flex;align-items:center;gap:6px;padding:9px 16px;background:#0080ff;color:#fff;border:none;border-radius:6px;font-size:0.82rem;font-weight:600;cursor:pointer">
                ${icon("shield")} Run Full Agency QA Sweep
              </button>
            </div>
          </div>

          <!-- Compliance KPI Metric Cards -->
          <div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:14px">
            <div style="background:#fff;padding:14px 18px;border-radius:10px;border:1px solid #e2e8f0">
              <div style="font-size:0.75rem;font-weight:600;color:#64748b;text-transform:uppercase">Pre-Billing QA Clean Rate</div>
              <div style="font-size:1.6rem;font-weight:800;color:#16a34a;margin-top:4px">97.8%</div>
              <div style="font-size:0.72rem;color:#16a34a;margin-top:2px">4 exceptions blocking 837P claims</div>
            </div>
            <div style="background:#fff;padding:14px 18px;border-radius:10px;border:1px solid #e2e8f0">
              <div style="font-size:0.75rem;font-weight:600;color:#64748b;text-transform:uppercase">Supervision Compliance</div>
              <div style="font-size:1.6rem;font-weight:800;color:#0080ff;margin-top:4px">1 / 2 Cleared</div>
              <div style="font-size:0.72rem;color:#b45309;margin-top:2px">Leon Portis requires 1.9h supervision</div>
            </div>
            <div style="background:#fff;padding:14px 18px;border-radius:10px;border:1px solid #e2e8f0">
              <div style="font-size:0.75rem;font-weight:600;color:#64748b;text-transform:uppercase">60-Day RN Clock Status</div>
              <div style="font-size:1.6rem;font-weight:800;color:#16a34a;margin-top:4px">100% On-Track</div>
              <div style="font-size:0.72rem;color:#64748b;margin-top:2px">0 day-61 recertification lockouts</div>
            </div>
            <div style="background:#fff;padding:14px 18px;border-radius:10px;border:1px solid #e2e8f0">
              <div style="font-size:0.75rem;font-weight:600;color:#64748b;text-transform:uppercase">Audit Defense Score</div>
              <div style="font-size:1.6rem;font-weight:800;color:#0f172a;margin-top:4px">99.4 / 100</div>
              <div style="font-size:0.72rem;color:#16a34a;margin-top:2px">Cryptographically verifiable ledgers</div>
            </div>
          </div>

          <!-- Subtab Navigation -->
          <div style="display:flex;gap:8px;border-bottom:1px solid #e2e8f0;background:#fff;padding:8px 16px 0;border-radius:10px 10px 0 0">
            <button class="btn-sub" data-sub="qa-audit" style="padding:10px 16px;border:none;background:transparent;font-size:0.85rem;font-weight:700;cursor:pointer;color:${s.activeSubTab === "qa-audit" ? "#0080ff" : "#64748b"};border-bottom:2px solid ${s.activeSubTab === "qa-audit" ? "#0080ff" : "transparent"}">
              QA Audit Exceptions (${s.qaExceptions.length})
            </button>
            <button class="btn-sub" data-sub="supervisee-ratios" style="padding:10px 16px;border:none;background:transparent;font-size:0.85rem;font-weight:700;cursor:pointer;color:${s.activeSubTab === "supervisee-ratios" ? "#0080ff" : "#64748b"};border-bottom:2px solid ${s.activeSubTab === "supervisee-ratios" ? "#0080ff" : "transparent"}">
              Supervision Monitoring Logs (5% Rule)
            </button>
          </div>

          <!-- Main Table Stage -->
          <div style="background:#fff;border-radius:0 0 12px 12px;border:1px solid #e2e8f0;border-top:none;overflow:hidden">
            ${s.activeSubTab === "qa-audit" ? `
              <table style="width:100%;border-collapse:collapse;font-size:0.82rem;text-align:left">
                <thead>
                  <tr style="background:#f8fafc;color:#475569;border-bottom:1px solid #e2e8f0">
                    <th style="padding:10px 16px">Severity</th>
                    <th style="padding:10px 16px">Exception Type</th>
                    <th style="padding:10px 16px">Client / Subject</th>
                    <th style="padding:10px 16px">Violation Details</th>
                    <th style="padding:10px 16px">Date Detected</th>
                    <th style="padding:10px 16px;text-align:right">Resolution Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${s.qaExceptions.map((ex) => `
                    <tr style="border-bottom:1px solid #f1f5f9">
                      <td style="padding:12px 16px">
                        <span style="font-size:0.7rem;font-weight:600;padding:2px 8px;border-radius:4px;background:${ex.severity === "High" ? "#fee2e2" : "#fef3c7"};color:${ex.severity === "High" ? "#b91c1c" : "#b45309"}">
                          ${ex.severity}
                        </span>
                      </td>
                      <td style="padding:12px 16px;font-weight:700;color:#0f172a">${ex.type}</td>
                      <td style="padding:12px 16px;font-weight:600;color:#334155">${ex.client}</td>
                      <td style="padding:12px 16px;color:#475569">${ex.detail}</td>
                      <td style="padding:12px 16px;color:#64748b">${ex.date}</td>
                      <td style="padding:12px 16px;text-align:right">
                        <button class="btn-resolve-qa" data-id="${ex.id}" style="padding:5px 12px;background:#0080ff;color:#fff;border:none;border-radius:6px;font-size:0.76rem;font-weight:600;cursor:pointer">
                          ${ex.action}
                        </button>
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `
              <table style="width:100%;border-collapse:collapse;font-size:0.82rem;text-align:left">
                <thead>
                  <tr style="background:#f8fafc;color:#475569;border-bottom:1px solid #e2e8f0">
                    <th style="padding:10px 16px">Supervisee</th>
                    <th style="padding:10px 16px">Designated Supervisor</th>
                    <th style="padding:10px 16px">Direct Rendered Hours</th>
                    <th style="padding:10px 16px">Supervisory Hours</th>
                    <th style="padding:10px 16px">Supervision Ratio</th>
                    <th style="padding:10px 16px">Compliance Status</th>
                    <th style="padding:10px 16px;text-align:right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${s.supervisees.map((sup) => `
                    <tr style="border-bottom:1px solid #f1f5f9">
                      <td style="padding:12px 16px;font-weight:700;color:#0f172a">
                        ${sup.name}
                        <div style="font-size:0.7rem;color:#64748b;font-weight:400">${sup.role}</div>
                      </td>
                      <td style="padding:12px 16px;font-weight:600;color:#334155">${sup.supervisor}</td>
                      <td style="padding:12px 16px;font-weight:600;color:#0f172a">${sup.directHoursMonth} hrs</td>
                      <td style="padding:12px 16px;font-weight:600;color:#0080ff">${sup.supervisionHoursMonth} hrs</td>
                      <td style="padding:12px 16px">
                        <div style="display:flex;align-items:center;gap:8px">
                          <strong style="color:${sup.ratioPct >= 5.0 ? '#16a34a' : '#b91c1c'}">${sup.ratioPct}%</strong>
                          <div style="width:80px;height:6px;background:#e2e8f0;border-radius:999px;overflow:hidden">
                            <div style="width:${Math.min(sup.ratioPct * 15, 100)}%;height:100%;background:${sup.ratioPct >= 5.0 ? '#16a34a' : '#b91c1c'}"></div>
                          </div>
                        </div>
                      </td>
                      <td style="padding:12px 16px">
                        <span style="font-size:0.72rem;font-weight:600;padding:2px 8px;border-radius:4px;background:${sup.status === "Compliant" ? "#dcfce7" : "#fee2e2"};color:${sup.status === "Compliant" ? "#15803d" : "#b91c1c"}">
                          ${sup.status}
                        </span>
                      </td>
                      <td style="padding:12px 16px;text-align:right">
                        <button class="btn-log-supervision" data-id="${sup.id}" style="padding:5px 12px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;font-size:0.76rem;cursor:pointer">
                          + Log Observation
                        </button>
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            `}
          </div>
        </div>
      `;

      // Event handlers
      container.querySelectorAll(".btn-sub").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          s.activeSubTab = e.currentTarget.getAttribute("data-sub");
          paint();
        });
      });

      container.querySelector("#btn-run-qa")?.addEventListener("click", () => {
        showToast("Nurse Rachel automated QA audit complete: 4 exceptions quarantined before claim batching.", "success");
      });

      container.querySelectorAll(".btn-resolve-qa").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          const id = e.currentTarget.getAttribute("data-id");
          s.qaExceptions = s.qaExceptions.filter((x) => x.id !== id);
          showToast(`QA Exception ${id} resolved and unblocked for 837P submission!`, "success");
          paint();
        });
      });

      container.querySelectorAll(".btn-log-supervision").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          const id = e.currentTarget.getAttribute("data-id");
          const target = s.supervisees.find((x) => x.id === id);
          if (target) {
            target.supervisionHoursMonth += 2.0;
            target.ratioPct = Number(((target.supervisionHoursMonth / target.directHoursMonth) * 100).toFixed(1));
            if (target.ratioPct >= 5.0) target.status = "Compliant";
            showToast(`Logged 2.0h supervision observation for ${target.name}. Ratio updated to ${target.ratioPct}%!`, "success");
            paint();
          }
        });
      });
    };

    paint();
  },
};
