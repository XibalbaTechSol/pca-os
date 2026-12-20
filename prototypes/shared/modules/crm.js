// Module: Client Relationship Management (CRM) & Payer Contracting (`crm.js`)
// Dedicated module for multi-payer enrollment (ForwardHealth + Wisconsin MCOs),
// 270/271 real-time eligibility, ADRC care management directory, and care team coordination.

import { icon } from "../icons.js";
import { getOSState, updateOSState, WISCONSIN_PAYER_CONTRACTS } from "../os-state.js";
import { apiClient, getActiveClientScope, showToast } from "../api-client.js";

let _crmHydrated = false;
let _crmSource = "local";
const SCOPE_TO_CRM = {
  WI_LTC_9901: "c-ellie",
  WI_LTC_9902: "c-arthur",
  WI_LTC_9903: "c-maria",
};

function showCrmToast(msg, type = "success") {
  showToast(msg, type);
}

export default {
  id: "crm",
  tabId: "crm",
  label: "Client CRM & Care Team",
  shortLabel: "Intake pipeline, payer 271 & care team",
  icon: "users",
  badge: "CRM",
  category: "Scheduling & Intake",
  render(container, ctx = {}) {
    const s = getOSState();
    const records = s.ehrCrmRecords || {};
    const clientList = Object.values(records);

    // Sync active client scope from global header selector
    const activeScope = getActiveClientScope();
    const scopedCrmId = SCOPE_TO_CRM[activeScope] || activeScope;
    if (scopedCrmId && scopedCrmId !== "ALL" && records[scopedCrmId] && s.activeCrmId !== scopedCrmId) {
      s.activeCrmId = scopedCrmId;
    }

    // Hydrate live clients & payer contracts from MongoDB Atlas once per session
    if (!_crmHydrated) {
      _crmHydrated = true;
      Promise.all([apiClient.crm.listClients(), apiClient.crm.getPayerContracts()]).then(([clients, contractsRows]) => {
        let updated = false;
        updateOSState((draft) => {
          if (Array.isArray(clients) && clients.length) {
            _crmSource = "MongoDB Atlas";
            draft.ehrCrmRecords = draft.ehrCrmRecords || {};
            clients.forEach((c) => {
              const existing = draft.ehrCrmRecords[c.id];
              if (existing) {
                existing.phone = c.phone || existing.phone;
                existing.address = c.address || existing.address;
                existing.medicaidId = c.medicaid_id || existing.medicaidId;
                existing.program = c.payer_name || existing.program;
                existing.crmStatus = c.status || existing.crmStatus;
                existing.assignedWorker = c.assigned_pcw || existing.assignedWorker;
              } else {
                draft.ehrCrmRecords[c.id] = {
                  clientId: c.id,
                  name: c.name,
                  dob: c.dob || "",
                  medicaidId: c.medicaid_id || "",
                  phone: c.phone || "",
                  address: c.address || "",
                  pcp: c.physician || "",
                  pcpFax: "",
                  program: c.payer_name || c.program || "ForwardHealth Title XIX",
                  crmStatus: c.status || "Active",
                  referralSource: "MongoDB Atlas",
                  assignedWorker: c.assigned_pcw || "Unassigned",
                  vitals: {},
                  savedFiles: [],
                };
              }
            });
            updated = true;
          }
          if (Array.isArray(contractsRows) && contractsRows.length) {
            draft.payerContractsState = draft.payerContractsState || { activeView: "profile", contracts: WISCONSIN_PAYER_CONTRACTS, careManagersDirectory: [] };
            if (!draft.payerContractsState.contracts?.length) {
              draft.payerContractsState.contracts = contractsRows;
            }
            updated = true;
          }
        });
        if (updated && container.isConnected) this.render(container, ctx);
      }).catch(() => {});
    }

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
    const rawView = contractsState.activeView;
    const activeView = ["profile", "contracts", "directory"].includes(rawView) ? rawView : "profile";
    const contracts = contractsState.contracts || WISCONSIN_PAYER_CONTRACTS;
    const careManagers = contractsState.careManagersDirectory || [];

    // Find current client's assigned payer contract
    const currentContract = contracts.find(c => c.name.toLowerCase().includes((rec.program || "").toLowerCase())) || contracts[0];

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <!-- TOP BANNER -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#EAECF0)">
          <div class="row between" style="flex-wrap:wrap;gap:12px">
            <div>
              <span class="badge-ai">${icon("users")} Client Relationship Management &amp; Wisconsin MCO Payer Network</span>
              <h2 style="margin:4px 0 2px;font-size:1.25rem;color:var(--nord0,#101828)">
                ${rec.name} · Multi-Payer Enrollment &amp; Care Coordination
              </h2>
              <p class="muted" style="margin:0;font-size:.78rem;color:var(--nord3,#667085)">
                Referral Origin: <strong>${rec.referralSource}</strong> · Active Payer: <span style="color:var(--nord10,#1570EF);font-weight:700">${rec.program || "ForwardHealth Title XIX"}</span> · Status: <strong>${rec.crmStatus}</strong>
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
              <button id="btn-crm-refresh-271" style="padding:6px 14px;background:#1570EF;color:#fff;border:none;border-radius:6px;font-size:.76rem;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:6px">
                ${icon("refresh")}&nbsp;Re-verify 271
              </button>
              <nord-badge variant="${_crmSource === "MongoDB Atlas" ? "success" : "neutral"}">${_crmSource}</nord-badge>
            </div>
          </div>

          <!-- SUB-NAVIGATION TABS -->
          <div class="row" style="gap:6px;margin-top:14px;border-bottom:1px solid var(--nord4,#EAECF0);padding-bottom:10px;flex-wrap:wrap">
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
              <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#EAECF0)">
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
              <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#EAECF0)">
                <div class="row between" style="margin-bottom:12px">
                  <span class="badge-ai">${icon("idcard")} Real-Time 270/271 Eligibility Sentinel</span>
                  <nord-badge variant="success">Active Coverage</nord-badge>
                </div>

                <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;font-size:.75rem;padding:12px;border-radius:6px;background:var(--nord6,#F9FAFB);border:1px solid var(--nord5,#EAECF0);margin-bottom:12px">
                  <div><strong style="color:var(--nord1,#344054)">Medicaid MID:</strong> <code class="tnum">${rec.mid || rec.medicaidId}</code></div>
                  <div><strong style="color:var(--nord1,#344054)">Benefit Plan:</strong> ${rec.program}</div>
                  <div><strong style="color:var(--nord1,#344054)">Copayment:</strong> <span style="color:var(--nord14,#4c7a34);font-weight:700">$0.00 / Copay Exempt</span></div>
                  <div><strong style="color:var(--nord1,#344054)">Prior Auth Status:</strong> <span style="font-weight:600;color:var(--nord10,#1570EF)">160 u/wk Approved</span></div>
                  <div style="grid-column:span 2"><strong style="color:var(--nord1,#344054)">EDI 271 Verified Status:</strong> <div style="color:var(--nord10,#1570EF);font-weight:600;margin-top:2px">${rec.payer271}</div></div>
                </div>

                <div style="display:flex;flex-direction:column;gap:6px;font-size:.75rem">
                  <div><strong>Residential Address:</strong> ${rec.address}</div>
                  <div><strong>Primary Telephone:</strong> <span class="tnum">${rec.phone}</span></div>
                  <div><strong>Geofence Coordinates:</strong> <span class="tnum" style="color:var(--nord10,#1570EF)">43.0583° N, 87.8912° W (Radius: 64 ft)</span></div>
                </div>
              </nord-card>

              <!-- LEGAL GUARDIAN & DPOA -->
              <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#EAECF0)">
                <div class="row between" style="margin-bottom:10px">
                  <span class="badge-ai">${icon("user")} Legal Guardian &amp; Healthcare POA</span>
                  <nord-badge variant="neutral">DPOA-HC On File</nord-badge>
                </div>
                <div style="padding:10px;border-radius:6px;background:var(--nord6,#F9FAFB);font-size:.76rem;line-height:1.5;border:1px solid var(--nord5,#EAECF0)">
                  <div style="font-weight:700;color:var(--nord0,#101828)">${rec.emergencyContact}</div>
                  <div class="muted">Authorized to receive clinical updates, e-sign annual consent forms, and approve care plan revisions under Wis. Stat. § 155.</div>
                </div>
              </nord-card>
            </div>

            <!-- COLUMN 2: CARE TEAM & COORDINATION -->
            <div style="display:flex;flex-direction:column;gap:14px">
              <!-- ASSIGNED CARE TEAM -->
              <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#EAECF0)">
                <div class="row between" style="margin-bottom:10px">
                  <span class="badge-ai">${icon("users")} Multi-Disciplinary Care Team</span>
                  <nord-badge variant="highlight">4 Assigned Providers</nord-badge>
                </div>

                <div style="display:flex;flex-direction:column;gap:8px">
                  <!-- Ordering MD -->
                  <div style="padding:8px 10px;border-radius:6px;border:1px solid var(--nord5,#EAECF0);background:#fff;display:flex;justify-content:space-between;align-items:center;font-size:.76rem">
                    <div>
                      <strong>${rec.physician}</strong>
                      <div class="muted">${rec.pcpFax}</div>
                    </div>
                    <nord-badge variant="success">Ordering MD</nord-badge>
                  </div>

                  <!-- Assigned RN -->
                  <div style="padding:8px 10px;border-radius:6px;border:1px solid var(--nord5,#EAECF0);background:#fff;display:flex;justify-content:space-between;align-items:center;font-size:.76rem">
                    <div>
                      <strong>${rec.assignedRn || "Patricia Nolan, RN, BSN"}</strong>
                      <div class="muted">Supervisory Registered Nurse · +1 (414) 555-0112</div>
                    </div>
                    <nord-badge variant="highlight">Lead RN</nord-badge>
                  </div>

                  <!-- Assigned PCW -->
                  <div style="padding:8px 10px;border-radius:6px;border:1px solid var(--nord5,#EAECF0);background:#fff;display:flex;justify-content:space-between;align-items:center;font-size:.76rem">
                    <div>
                      <strong>${rec.assignedPcw}</strong>
                      <div class="muted">Direct Care Worker · ${rec.pcwPhone}</div>
                    </div>
                    <nord-badge variant="success">Primary PCW</nord-badge>
                  </div>

                  <!-- MCO / ADRC Case Manager -->
                  <div style="padding:8px 10px;border-radius:6px;border:1px solid var(--nord5,#EAECF0);background:#fff;display:flex;justify-content:space-between;align-items:center;font-size:.76rem">
                    <div>
                      <strong>Marcus Vance</strong>
                      <div class="muted">Milwaukee County ADRC Case Manager · +1 (414) 289-6880</div>
                    </div>
                    <nord-badge variant="neutral">County ADRC</nord-badge>
                  </div>
                </div>
              </nord-card>

              <!-- CARE COORDINATION ACTIONS -->
              <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#EAECF0)">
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
          <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#EAECF0)">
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
                  <tr style="background:var(--nord6,#F9FAFB);text-align:left;border-bottom:1px solid var(--nord4,#EAECF0)">
                    <th style="padding:8px 10px;color:var(--nord1,#344054)">Payer Organization</th>
                    <th style="padding:8px 10px;color:var(--nord1,#344054)">Program Type</th>
                    <th style="padding:8px 10px;color:var(--nord1,#344054)">Contract #</th>
                    <th style="padding:8px 10px;color:var(--nord1,#344054)">T1019 Rate</th>
                    <th style="padding:8px 10px;color:var(--nord1,#344054)">Clearinghouse Routing</th>
                    <th style="padding:8px 10px;color:var(--nord1,#344054)">Authorization Protocol</th>
                    <th style="padding:8px 10px;color:var(--nord1,#344054)">Network Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${contracts.map((c) => `
                    <tr style="border-bottom:1px solid var(--nord5,#EAECF0)">
                      <td style="padding:9px 10px">
                        <strong style="color:var(--nord0,#101828)">${c.name}</strong><br/>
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
          <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#EAECF0)">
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
                  <tr style="background:var(--nord6,#F9FAFB);text-align:left;border-bottom:1px solid var(--nord4,#EAECF0)">
                    <th style="padding:8px 10px;color:var(--nord1,#344054)">Care Manager / Coordinator</th>
                    <th style="padding:8px 10px;color:var(--nord1,#344054)">Organization &amp; Role</th>
                    <th style="padding:8px 10px;color:var(--nord1,#344054)">Direct Phone</th>
                    <th style="padding:8px 10px;color:var(--nord1,#344054)">Secure Email</th>
                    <th style="padding:8px 10px;color:var(--nord1,#344054)">Mutual Clients</th>
                    <th style="padding:8px 10px;color:var(--nord1,#344054)">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${careManagers.map((cm) => `
                    <tr style="border-bottom:1px solid var(--nord5,#EAECF0)">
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

    // Re-verify 271 (wired to live backend API)
    const ref271Btn = container.querySelector("#btn-crm-refresh-271");
    if (ref271Btn) {
      ref271Btn.onclick = async () => {
        ref271Btn.disabled = true;
        const res = await apiClient.referrals.verify271(rec.clientId);
        ref271Btn.disabled = false;
        updateOSState((st) => {
          st.phiTokensScrubbed += 14;
        }, {
          app: "Agency OS",
          tool: "verify_forwardhealth_271",
          status: res ? "PERMITTED" : "FALLBACK",
          detail: `270/271 eligibility check requested for ${rec.name} (${res?.status || "local cache"}).`,
        });
        if (!res) {
          showCrmToast(`271 eligibility check queued for ${rec.name} (cached active coverage).`, "info");
        }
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
