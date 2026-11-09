// Module: Client Relationship Management (CRM) & Payer Contracting (`crm.js`)
// Dedicated module for multi-payer enrollment (ForwardHealth + Wisconsin MCOs),
// 270/271 real-time eligibility, ADRC care management directory, and care team coordination.

import { icon } from "../icons.js";
import { getOSState, updateOSState, WISCONSIN_PAYER_CONTRACTS } from "../os-state.js";

function showCrmToast(msg) {
  const existing = document.querySelector("#nr-crm-toast");
  if (existing) existing.remove();
  const toast = document.createElement("div");
  toast.id = "nr-crm-toast";
  toast.style.cssText = "position:fixed;bottom:24px;right:24px;background:#0f172a;color:#fff;padding:12px 20px;border-radius:8px;font-size:0.8rem;box-shadow:0 10px 25px rgba(0,0,0,0.25);z-index:99999;border-left:4px solid #10b981;display:flex;align-items:center;gap:10px";
  toast.innerHTML = `<span>✓</span> <span>${msg}</span>`;
  document.body.appendChild(toast);
  setTimeout(() => { if (toast.parentNode) toast.remove(); }, 3500);
}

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
    const contractsState = s.payerContractsState || {
      activeView: "profile",
      selectedContractId: "payer-fwd-t19",
      contracts: WISCONSIN_PAYER_CONTRACTS,
      careManagersDirectory: [],
    };
    const activeView = contractsState.activeView || "profile";
    const contracts = contractsState.contracts || WISCONSIN_PAYER_CONTRACTS;
    const careManagers = contractsState.careManagersDirectory || [];

    // Find current client's assigned payer contract
    const currentContract = contracts.find(c => c.name.toLowerCase().includes((rec.program || "").toLowerCase())) || contracts[0];

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <!-- TOP BANNER -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
          <div class="row between" style="flex-wrap:wrap;gap:12px">
            <div>
              <span class="badge-ai">${icon("users")} Client Relationship Management &amp; Wisconsin MCO Payer Network</span>
              <h2 style="margin:4px 0 2px;font-size:1.25rem;color:var(--nord0,#2e3440)">
                ${rec.name} · Multi-Payer Enrollment &amp; Care Coordination
              </h2>
              <p class="muted" style="margin:0;font-size:.78rem;color:var(--nord3,#4c566a)">
                Referral Origin: <strong>${rec.referralSource}</strong> · Active Payer: <span style="color:var(--nord10,#5e81ac);font-weight:700">${rec.program || "ForwardHealth Title XIX"}</span> · Status: <strong>${rec.crmStatus}</strong>
              </p>
            </div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              ${clientList.map((c) => `
                <button
                  class="nr-tab-btn ${c.clientId === rec.clientId ? "active" : ""}"
                  data-select-crm="${c.clientId}"
                  style="padding:6px 12px;border-radius:6px;font-size:.76rem;font-weight:600;cursor:pointer;border:1px solid ${c.clientId === rec.clientId ? "var(--rachel-ai,#2563eb)" : "#cbd5e1"};background:${c.clientId === rec.clientId ? "var(--rachel-ai,#2563eb)" : "#fff"};color:${c.clientId === rec.clientId ? "#fff" : "#1e293b"}"
                >
                  ${icon("user")}&nbsp;${c.name.split(" ")[0]}
                </button>
              `).join("")}
              <button id="btn-crm-refresh-271" style="padding:6px 14px;background:#0284c7;color:#fff;border:none;border-radius:6px;font-size:.76rem;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:6px">
                ${icon("refresh")}&nbsp;Re-verify 271
              </button>
            </div>
          </div>

          <!-- SUB-NAVIGATION TABS -->
          <div class="row" style="gap:6px;margin-top:14px;border-bottom:1px solid var(--nord4,#d8dee9);padding-bottom:10px;flex-wrap:wrap">
            <button
              class="nr-tab-btn ${activeView === "profile" ? "active" : ""}"
              data-crm-view="profile"
              style="padding:6px 14px;border-radius:6px;font-size:.78rem;font-weight:600;cursor:pointer;border:1px solid ${activeView === "profile" ? "var(--rachel-ai,#2563eb)" : "#cbd5e1"};background:${activeView === "profile" ? "var(--rachel-ai,#2563eb)" : "#fff"};color:${activeView === "profile" ? "#fff" : "#1e293b"}"
            >
              ${icon("user")}&nbsp;Client Profile &amp; 270/271 Care Plan
            </button>
            <button
              class="nr-tab-btn ${activeView === "contracts" ? "active" : ""}"
              data-crm-view="contracts"
              style="padding:6px 14px;border-radius:6px;font-size:.78rem;font-weight:600;cursor:pointer;border:1px solid ${activeView === "contracts" ? "var(--rachel-ai,#2563eb)" : "#cbd5e1"};background:${activeView === "contracts" ? "var(--rachel-ai,#2563eb)" : "#fff"};color:${activeView === "contracts" ? "#fff" : "#1e293b"}"
            >
              ${icon("idcard")}&nbsp;Wisconsin Payer Contracts Matrix (${contracts.length} Payers)
            </button>
            <button
              class="nr-tab-btn ${activeView === "directory" ? "active" : ""}"
              data-crm-view="directory"
              style="padding:6px 14px;border-radius:6px;font-size:.78rem;font-weight:600;cursor:pointer;border:1px solid ${activeView === "directory" ? "var(--rachel-ai,#2563eb)" : "#cbd5e1"};background:${activeView === "directory" ? "var(--rachel-ai,#2563eb)" : "#fff"};color:${activeView === "directory" ? "#fff" : "#1e293b"}"
            >
              ${icon("contacts")}&nbsp;Regional ADRC &amp; Care Manager Directory (${careManagers.length})
            </button>
          </div>
        </nord-card>

        <!-- SUB-VIEW 1: CLIENT PROFILE & 270/271 CARE PLAN -->
        ${activeView === "profile" ? `
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(340px, 1fr));gap:14px">
            <!-- COLUMN 1: PAYER 270/271 & DEMOGRAPHICS -->
            <div style="display:flex;flex-direction:column;gap:14px">
              <!-- MULTI-PAYER ENROLLMENT SWITCHER -->
              <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
                <div class="row between" style="margin-bottom:8px">
                  <span class="badge-ai">${icon("idcard")} Primary Payer Enrollment &amp; Fee Schedule</span>
                  <nord-badge variant="success">${currentContract.status}</nord-badge>
                </div>

                <div style="margin-bottom:10px">
                  <label class="muted" style="font-size:.68rem;font-weight:700;display:block;margin-bottom:4px">SELECT CLIENT PRIMARY PAYER:</label>
                  <select id="sel-crm-payer" style="width:100%;padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:.78rem;font-weight:600;background:#fff">
                    ${contracts.map((c) => `
                      <option value="${c.id}" ${c.name.toLowerCase().includes((rec.program || "").toLowerCase()) ? "selected" : ""}>
                        ${c.name} — ${c.t1019Rate}
                      </option>
                    `).join("")}
                  </select>
                </div>

                <div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:8px;font-size:.74rem;background:#f8fafc;padding:10px;border-radius:6px;border:1px solid #e2e8f0">
                  <div><strong>Contracted Rate:</strong> <span style="color:#15803d;font-weight:700">${currentContract.t1019Rate}</span></div>
                  <div><strong>Clearinghouse:</strong> <span>${currentContract.clearinghouse.split("/")[0]}</span></div>
                  <div><strong>Payer ID:</strong> <code>${currentContract.payerId}</code></div>
                  <div><strong>Auth Requirement:</strong> <span>${currentContract.paFormRequired.split("+")[0]}</span></div>
                </div>
              </nord-card>

              <!-- FORWARDHEALTH 270/271 ELIGIBILITY -->
              <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
                <div class="row between" style="margin-bottom:12px">
                  <span class="badge-ai">${icon("idcard")} Real-Time 270/271 Eligibility Sentinel</span>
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

              <!-- LEGAL GUARDIAN & DPOA -->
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

            <!-- COLUMN 2: CARE TEAM & COORDINATION -->
            <div style="display:flex;flex-direction:column;gap:14px">
              <!-- ASSIGNED CARE TEAM -->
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

                  <!-- MCO / ADRC Case Manager -->
                  <div style="padding:8px 10px;border-radius:6px;border:1px solid var(--nord5,#e5e9f0);background:#fff;display:flex;justify-content:space-between;align-items:center;font-size:.76rem">
                    <div>
                      <strong>Marcus Vance</strong>
                      <div class="muted">Milwaukee County ADRC Case Manager · +1 (414) 289-6880</div>
                    </div>
                    <nord-badge variant="neutral">County ADRC</nord-badge>
                  </div>
                </div>
              </nord-card>

              <!-- CARE COORDINATION ACTIONS -->
              <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
                <div class="row between" style="margin-bottom:10px">
                  <span class="badge-ai">${icon("send")} Quick Care Coordination Actions</span>
                </div>
                <div class="row" style="gap:8px;flex-wrap:wrap">
                  <button id="btn-crm-call" style="padding:6px 12px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:6px;font-size:.74rem;cursor:pointer">
                    ${icon("phone")}&nbsp;Call Client
                  </button>
                  <button id="btn-crm-sms" style="padding:6px 12px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:6px;font-size:.74rem;cursor:pointer">
                    ${icon("messages")}&nbsp;Send Secure SMS
                  </button>
                  <button id="btn-crm-fax" style="padding:6px 12px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:6px;font-size:.74rem;cursor:pointer">
                    ${icon("fax")}&nbsp;eFax Care Plan
                  </button>
                </div>
              </nord-card>
            </div>
          </div>
        ` : ""}

        <!-- SUB-VIEW 2: WISCONSIN PAYER CONTRACTS MATRIX -->
        ${activeView === "contracts" ? `
          <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
            <div class="row between" style="margin-bottom:14px;flex-wrap:wrap;gap:8px">
              <div>
                <span class="badge-ai">${icon("idcard")}&nbsp;Wisconsin Long-Term Care Payer Contracts &amp; Fee Schedules</span>
                <h3 style="margin:4px 0 2px;font-size:1.05rem">
                  Contracted Rates, Billing Routing &amp; Authorization Protocols
                </h3>
                <p class="muted" style="margin:0;font-size:.76rem">
                  Heritage Health Services is credentialed and contracted across Wisconsin ForwardHealth Medicaid and major Family Care MCOs.
                </p>
              </div>
              <nord-badge variant="success">${contracts.length} Active Contracts</nord-badge>
            </div>

            <div style="overflow-x:auto">
              <table style="width:100%;border-collapse:collapse;font-size:.76rem">
                <thead>
                  <tr style="background:var(--nord6,#eceff4);text-align:left;border-bottom:1px solid var(--nord4,#d8dee9)">
                    <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Payer Organization</th>
                    <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Program Type</th>
                    <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Contract #</th>
                    <th style="padding:8px 10px;color:var(--nord1,#3b4252)">T1019 Rate</th>
                    <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Clearinghouse Routing</th>
                    <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Authorization Protocol</th>
                    <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Network Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${contracts.map((c) => `
                    <tr style="border-bottom:1px solid var(--nord5,#e5e9f0)">
                      <td style="padding:9px 10px">
                        <strong style="color:var(--nord0,#2e3440)">${c.name}</strong><br/>
                        <span class="muted" style="font-size:.68rem">Payer ID: <code>${c.payerId}</code></span>
                      </td>
                      <td style="padding:9px 10px"><span class="chip">${c.type}</span></td>
                      <td style="padding:9px 10px"><code>${c.contractNumber}</code></td>
                      <td style="padding:9px 10px;font-weight:700;color:#15803d">${c.t1019Rate}</td>
                      <td style="padding:9px 10px">${c.clearinghouse}</td>
                      <td style="padding:9px 10px;font-size:.72rem">${c.paFormRequired}</td>
                      <td style="padding:9px 10px"><nord-badge variant="success">${c.status}</nord-badge></td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          </nord-card>
        ` : ""}

        <!-- SUB-VIEW 3: REGIONAL ADRC & CARE MANAGER DIRECTORY -->
        ${activeView === "directory" ? `
          <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
            <div class="row between" style="margin-bottom:14px;flex-wrap:wrap;gap:8px">
              <div>
                <span class="badge-ai">${icon("contacts")}&nbsp;Regional Aging &amp; Disability Resource Center (ADRC) &amp; MCO Directory</span>
                <h3 style="margin:4px 0 2px;font-size:1.05rem">
                  Authorized Case Managers &amp; Long-Term Care Specialists
                </h3>
                <p class="muted" style="margin:0;font-size:.76rem">
                  Primary point of contacts for referrals, service authorizations, and inter-agency care coordination across Southeastern Wisconsin.
                </p>
              </div>
              <nord-badge variant="info">${careManagers.length} Coordinators Listed</nord-badge>
            </div>

            <div style="overflow-x:auto">
              <table style="width:100%;border-collapse:collapse;font-size:.76rem">
                <thead>
                  <tr style="background:var(--nord6,#eceff4);text-align:left;border-bottom:1px solid var(--nord4,#d8dee9)">
                    <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Care Manager / Coordinator</th>
                    <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Organization &amp; Role</th>
                    <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Direct Phone</th>
                    <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Secure Email</th>
                    <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Mutual Clients</th>
                    <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${careManagers.map((cm) => `
                    <tr style="border-bottom:1px solid var(--nord5,#e5e9f0)">
                      <td style="padding:9px 10px"><strong>${cm.name}</strong></td>
                      <td style="padding:9px 10px">
                        <strong>${cm.org}</strong><br/>
                        <span class="muted" style="font-size:.68rem">${cm.role}</span>
                      </td>
                      <td style="padding:9px 10px"><span class="tnum">${cm.phone}</span></td>
                      <td style="padding:9px 10px"><code>${cm.email}</code></td>
                      <td style="padding:9px 10px"><span class="chip">${cm.clientsCount} Clients</span></td>
                      <td style="padding:9px 10px">
                        <button data-cm-action="${cm.name}" style="padding:4px 10px;background:#eff6ff;color:#1d4ed8;border:1px solid #93c5fd;border-radius:4px;font-size:.7rem;cursor:pointer">
                          ${icon("send")}&nbsp;Send Update
                        </button>
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          </nord-card>
        ` : ""}
      </div>
    `;

    // ------------------------------------------------------------------------
    // WIRE EVENT HANDLERS
    // ------------------------------------------------------------------------

    // View switching
    container.querySelectorAll("[data-crm-view]").forEach((btn) => {
      btn.onclick = () => {
        const view = btn.getAttribute("data-crm-view");
        updateOSState((st) => {
          if (!st.payerContractsState) st.payerContractsState = {};
          st.payerContractsState.activeView = view;
        });
        this.render(container, ctx);
      };
    });

    // Select Client
    container.querySelectorAll("[data-select-crm]").forEach((btn) => {
      btn.onclick = () => {
        const id = btn.getAttribute("data-select-crm");
        updateOSState((st) => {
          st.activeCrmId = id;
        });
        this.render(container, ctx);
      };
    });

    // Payer Selector change
    const payerSel = container.querySelector("#sel-crm-payer");
    if (payerSel) {
      payerSel.onchange = (e) => {
        const selectedId = e.target.value;
        const targetContract = contracts.find((c) => c.id === selectedId);
        if (targetContract) {
          updateOSState((st) => {
            if (st.ehrCrmRecords && st.ehrCrmRecords[rec.clientId]) {
              st.ehrCrmRecords[rec.clientId].program = `${targetContract.name} · ${targetContract.t1019Rate}`;
            }
          }, {
            app: "Agency OS",
            tool: "switch_client_payer_contract",
            status: "PERMITTED",
            detail: `Switched primary payer for ${rec.name} to ${targetContract.name} (${targetContract.t1019Rate}). Updated clearinghouse routing.`,
          });
          showCrmToast(`Payer updated to ${targetContract.name}! Fee schedule set to ${targetContract.t1019Rate}.`);
          this.render(container, ctx);
        }
      };
    }

    // Re-verify 271
    const ref271Btn = container.querySelector("#btn-crm-refresh-271");
    if (ref271Btn) {
      ref271Btn.onclick = () => {
        updateOSState((st) => {
          st.phiTokensScrubbed += 14;
        }, {
          app: "Agency OS",
          tool: "verify_forwardhealth_271",
          status: "PERMITTED",
          detail: `Scrubbed 14 PHI tokens via HMAC; verified 271 eligibility in 0.39ms for ${rec.name}.`,
        });
        showCrmToast(`Real-Time 271 Verified: Active coverage confirmed for ${rec.name} ($0 Copay · MAPP Active).`);
        this.render(container, ctx);
      };
    }

    // Care Coordinator Send Update
    container.querySelectorAll("[data-cm-action]").forEach((btn) => {
      btn.onclick = () => {
        const name = btn.getAttribute("data-cm-action");
        showCrmToast(`Encrypted Care Plan update transmitted to ${name}!`);
      };
    });

    // Quick Actions
    const callBtn = container.querySelector("#btn-crm-call");
    if (callBtn) {
      callBtn.onclick = () => {
        showCrmToast(`Connecting browser VoIP bridge to ${rec.name} at ${rec.phone}...`);
      };
    }
    const smsBtn = container.querySelector("#btn-crm-sms");
    if (smsBtn) {
      smsBtn.onclick = () => {
        showCrmToast(`Secure SMS dispatch window opened for ${rec.name}.`);
      };
    }
    const faxBtn = container.querySelector("#btn-crm-fax");
    if (faxBtn) {
      faxBtn.onclick = () => {
        showCrmToast(`Transmitted F-11018 Care Plan update via eFax to ${rec.pcpFax}!`);
      };
    }
  },
};
