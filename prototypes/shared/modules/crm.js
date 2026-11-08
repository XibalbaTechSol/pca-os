// Module: Client Relationship Management (CRM)
// Dedicated module for client intake pipeline, payer 270/271 eligibility, guardian/DPOA contacts, and care team assignments.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";

export default {
  id: "crm",
  tabId: "crm",
  label: "Client CRM & Care Team",
  shortLabel: "Intake pipeline, payer 271 & care team",
  icon: "users",
  badge: "CRM",
  category: "Clinical & Care",
  render(container, ctx = {}) {
    const s = getOSState();
    const records = s.ehrCrmRecords || {};
    const clientList = Object.values(records);
    if (!clientList.length) {
      container.innerHTML = `<nord-card padding="m"><p class="muted">No CRM records found.</p></nord-card>`;
      return;
    }

    if (!s.activeCrmId || !records[s.activeCrmId]) {
      s.activeCrmId = clientList[0].clientId;
    }

    const rec = records[s.activeCrmId] || clientList[0];

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <!-- Top Banner -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
          <div class="row between" style="flex-wrap:wrap;gap:12px">
            <div>
              <span class="badge-ai">${icon("users")} Client Relationship Management &amp; Care Team</span>
              <h2 style="margin:4px 0 2px;font-size:1.25rem;color:var(--nord0,#2e3440)">
                ${rec.name} · Client Intake &amp; Care Coordination
              </h2>
              <p class="muted" style="margin:0;font-size:.78rem;color:var(--nord3,#4c566a)">
                Referral Origin: <strong>${rec.referralSource}</strong> · Status: <span style="color:var(--nord10,#5e81ac);font-weight:700">${rec.crmStatus}</span>
              </p>
            </div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              ${clientList.map((c) => `
                <nord-button size="s" variant="${c.clientId === rec.clientId ? "primary" : "default"}" data-select-crm="${c.clientId}">
                  ${icon("users")}&nbsp;${c.name.split(" ")[0]}
                </nord-button>
              `).join("")}
              <nord-button size="s" variant="plain" id="btn-crm-refresh-271">
                ${icon("refresh")}&nbsp;Re-verify 271
              </nord-button>
            </div>
          </div>
        </nord-card>

        <!-- Main 2-Column Layout -->
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">
          <!-- Column 1: Client Demographics & Payer 270/271 Eligibility -->
          <div style="display:flex;flex-direction:column;gap:14px">
            <!-- Payer & Demographics -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:12px">
                <span class="badge-ai">${icon("idcard")} ForwardHealth 270/271 Eligibility</span>
                <nord-badge variant="success">Active Coverage</nord-badge>
              </div>

              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;font-size:.75rem;padding:12px;border-radius:6px;background:var(--nord6,#eceff4);border:1px solid var(--nord5,#e5e9f0);margin-bottom:12px">
                <div><strong style="color:var(--nord1,#3b4252)">Medicaid MID:</strong> <code class="tnum">${rec.mid || rec.medicaidId}</code></div>
                <div><strong style="color:var(--nord1,#3b4252)">Benefit Plan:</strong> ${rec.program}</div>
                <div><strong style="color:var(--nord1,#3b4252)">Copayment:</strong> <span style="color:var(--nord14,#4c7a34);font-weight:700">$0.00 / Copay Exempt</span></div>
                <div><strong style="color:var(--nord1,#3b4252)">Prior Auth Status:</strong> <span style="font-weight:600;color:var(--nord10,#5e81ac)">160 u/wk Approved</span></div>
                <div style="grid-column:span 2"><strong style="color:var(--nord1,#3b4252)">EDI 271 Verified Status:</strong> <div style="color:var(--nord10,#5e81ac);font-weight:600;margin-top:2px">${rec.payer271}</div></div>
              </div>

              <div style="display:flex;flex-direction:column;gap:6px;font-size:.75rem">
                <div><strong>Residential Address:</strong> ${rec.address}</div>
                <div><strong>Primary Telephone:</strong> <span class="tnum">${rec.phone}</span></div>
                <div><strong>Geofence Coordinates:</strong> <span class="tnum" style="color:var(--nord10,#5e81ac)">43.0583° N, 87.8912° W (Radius: 64 ft)</span></div>
              </div>
            </nord-card>

            <!-- Family & Legal Guardian / POA -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:10px">
                <span class="badge-ai">${icon("user")} Legal Guardian &amp; Healthcare POA</span>
                <nord-badge variant="neutral">DPOA-HC On File</nord-badge>
              </div>
              <div style="padding:10px;border-radius:6px;background:var(--nord6,#eceff4);font-size:.76rem;line-height:1.5;border:1px solid var(--nord5,#e5e9f0)">
                <div style="font-weight:700;color:var(--nord0,#2e3440)">${rec.emergencyContact}</div>
                <div class="muted">Authorized to receive clinical updates, e-sign annual consent forms, and approve care plan revisions under Wis. Stat. § 155.</div>
              </div>
            </nord-card>
          </div>

          <!-- Column 2: Care Team Directory & Intake History -->
          <div style="display:flex;flex-direction:column;gap:14px">
            <!-- Assigned Care Team -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:10px">
                <span class="badge-ai">${icon("users")} Multi-Disciplinary Care Team</span>
                <nord-badge variant="highlight">4 Assigned Providers</nord-badge>
              </div>

              <div style="display:flex;flex-direction:column;gap:8px">
                <!-- Ordering MD -->
                <div style="padding:8px 10px;border-radius:6px;border:1px solid var(--nord5,#e5e9f0);background:#fff;display:flex;justify-content:space-between;align-items:center;font-size:.76rem">
                  <div>
                    <strong>${rec.physician}</strong>
                    <div class="muted">${rec.pcpFax}</div>
                  </div>
                  <nord-badge variant="success">Ordering MD</nord-badge>
                </div>

                <!-- Assigned RN -->
                <div style="padding:8px 10px;border-radius:6px;border:1px solid var(--nord5,#e5e9f0);background:#fff;display:flex;justify-content:space-between;align-items:center;font-size:.76rem">
                  <div>
                    <strong>${rec.assignedRn || "Patricia Nolan, RN, BSN"}</strong>
                    <div class="muted">Supervisory Registered Nurse · +1 (414) 555-0112</div>
                  </div>
                  <nord-badge variant="highlight">Lead RN</nord-badge>
                </div>

                <!-- Assigned PCW -->
                <div style="padding:8px 10px;border-radius:6px;border:1px solid var(--nord5,#e5e9f0);background:#fff;display:flex;justify-content:space-between;align-items:center;font-size:.76rem">
                  <div>
                    <strong>${rec.assignedPcw}</strong>
                    <div class="muted">Direct Care Worker · ${rec.pcwPhone}</div>
                  </div>
                  <nord-badge variant="success">Primary PCW</nord-badge>
                </div>

                <!-- County ADRC Case Manager -->
                <div style="padding:8px 10px;border-radius:6px;border:1px solid var(--nord5,#e5e9f0);background:#fff;display:flex;justify-content:space-between;align-items:center;font-size:.76rem">
                  <div>
                    <strong>Marcus Vance</strong>
                    <div class="muted">Milwaukee County ADRC Case Manager · +1 (414) 289-6880</div>
                  </div>
                  <nord-badge variant="neutral">County ADRC</nord-badge>
                </div>
              </div>
            </nord-card>

            <!-- Care Coordination Actions -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:10px">
                <span class="badge-ai">${icon("send")} Quick Care Coordination Actions</span>
              </div>
              <div class="row" style="gap:8px;flex-wrap:wrap">
                <nord-button size="s" data-crm-action="call" title="Call Client / Guardian">
                  ${icon("phone")}&nbsp;Call Client
                </nord-button>
                <nord-button size="s" data-crm-action="sms" title="Send SMS Dispatch">
                  ${icon("chat")}&nbsp;SMS Care Team
                </nord-button>
                <nord-button size="s" data-crm-action="fax" title="Send eFax to Ordering Physician">
                  ${icon("printer")}&nbsp;eFax MD
                </nord-button>
                <nord-button size="s" variant="primary" data-crm-action="ehr" title="Open Clinical EHR Chart">
                  ${icon("vitals")}&nbsp;Open EHR Chart
                </nord-button>
              </div>
            </nord-card>
          </div>
        </div>
      </div>
    `;

    // Client switcher
    container.querySelectorAll("[data-select-crm]").forEach((btn) => {
      btn.onclick = () => {
        s.activeCrmId = btn.getAttribute("data-select-crm");
        updateOSState((draft) => {
          draft.activeCrmId = s.activeCrmId;
        });
        this.render(container, ctx);
      };
    });

    // Re-verify 271 button
    const refreshBtn = container.querySelector("#btn-crm-refresh-271");
    if (refreshBtn) {
      refreshBtn.onclick = () => {
        alert(`ForwardHealth X12 270/271 Real-Time Check: Member ${rec.name} (${rec.mid}) is ELIGIBLE under Title XIX Personal Care with $0 Copay.`);
      };
    }

    // Quick actions
    container.querySelectorAll("[data-crm-action]").forEach((btn) => {
      btn.onclick = () => {
        const act = btn.getAttribute("data-crm-action");
        if (act === "call" && ctx.onSwitchTab) ctx.onSwitchTab("voice");
        if (act === "sms" && ctx.onSwitchTab) ctx.onSwitchTab("messaging");
        if (act === "fax" && ctx.onSwitchTab) ctx.onSwitchTab("fax");
        if (act === "ehr" && ctx.onSwitchTab) ctx.onSwitchTab("ehr");
      };
    });
  },
};
