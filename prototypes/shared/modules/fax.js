// Module: SRFax Healthcare Cloud Fax Center
// HIPAA Compliant Cloud Facsimile Transmission Suite (45 CFR § 164.530(c) & Wis. Stat. § 146.82)
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";
import { showToast } from "../api-client.js";
import { viewVaultPdf, viewFormPdf } from "../pdf-viewer.js";

const DEFAULT_INBOUND_FAXES = [
  {
    id: "fax-in-01",
    from: "Froedtert Hospital Discharge Planning (+1-414-805-3666)",
    fromNumber: "4148053666",
    docType: "Hospital Discharge Summary & Orders",
    clientName: "Arthur Kowalski",
    clientId: "c-arthur",
    pages: 4,
    receivedAt: "Today 08:14 AM",
    status: "Pending Filing",
    filedToEhr: false,
    fileId: "v-doc-1",
    fileName: "ROI_Aurora_Sinai_Discharge_Arthur_Kowalski.pdf",
    hash: "0x8a41f92c10b88e10",
  },
  {
    id: "fax-in-02",
    from: "Aurora Medical Group — Dr. Sarah Chen Clinic (+1-414-649-6000)",
    fromNumber: "4146496000",
    docType: "Signed 30-Day Physician Face-to-Face (F2F) Attestation",
    clientName: "Arthur Kowalski",
    clientId: "c-arthur",
    pages: 2,
    receivedAt: "Yesterday 04:32 PM",
    status: "Filed to EHR",
    filedToEhr: true,
    fileId: "ehr-f2",
    fileName: "Aurora_Sinai_30Day_F2F_Encounter_Dr_Chen.pdf",
    hash: "0x3c92b0fa1182994a",
  },
  {
    id: "fax-in-03",
    from: "ForwardHealth Prior Authorization Unit (+1-608-221-8815)",
    fromNumber: "6082218815",
    docType: "F-11018 PA Notice of Decision (APPROVED 40 hrs/wk T1019)",
    clientName: "Eleanor Jenkins",
    clientId: "c-ellie",
    pages: 3,
    receivedAt: "Yesterday 11:20 AM",
    status: "Filed to EHR",
    filedToEhr: true,
    fileId: "ehr-e1",
    fileName: "ForwardHealth_PA_Approved_Eleanor_Jenkins.pdf",
    hash: "0x1d44a982bb90883c",
  },
];

const DEFAULT_OUTBOUND_FAXES = [
  {
    id: "fax-out-01",
    to: "Aurora St. Luke's Medical Records (+1-414-649-7000)",
    toNumber: "4146497000",
    docType: "HIPAA ROI (DHS F-82009) Medical Records Request",
    clientName: "Arthur Kowalski",
    pages: 2,
    sentAt: "Today 07:45 AM",
    duration: "1m 18s",
    status: "Delivered (OK 200)",
    hash: "0x9e88c1441d88118b",
    fileId: "F-82009",
    fileName: "F-82009_HIPAA_ROI_Arthur_Kowalski.pdf",
  },
  {
    id: "fax-out-02",
    to: "ForwardHealth PA Committee (+1-608-221-8815)",
    toNumber: "6082218815",
    docType: "ForwardHealth PA/RF F-11018 + CMS-485 Packet",
    clientName: "Arthur Kowalski",
    pages: 12,
    sentAt: "Nov 6, 2026 02:15 PM",
    duration: "4m 52s",
    status: "Delivered (OK 200)",
    hash: "0x7f12e499bb84441d",
    fileId: "F-11018",
    fileName: "F-11018_PARF_Arthur_Kowalski_Sealed.pdf",
  },
];

const DEFAULT_AUDIT_LOGS = [
  { time: "Today 08:15 AM", actor: "System Daemon (T.38 TLS)", action: "INBOUND_FAX_RECEIVED", detail: "Received 4-page T.38 stream from Froedtert (+1-414-805-3666). SHA-256 sealed.", ip: "10.0.4.12" },
  { time: "Today 07:45 AM", actor: "Rachel Green, RN", action: "OUTBOUND_FAX_DISPATCHED", detail: "Transmitted F-82009 ROI to Aurora (+1-414-649-7000). Delivered OK 200.", ip: "192.168.1.84" },
  { time: "Yesterday 04:35 PM", actor: "Patricia Nolan, RN", action: "EHR_VAULT_ATTACHMENT", detail: "Filed 2-page F2F signed attestation into Arthur Kowalski's chart.", ip: "192.168.1.92" },
];

export default {
  id: "fax",
  tabId: "fax",
  label: "SRFax Cloud",
  shortLabel: "HIPAA eFax · SRFax Healthcare Enterprise Suite",
  icon: "printer",
  badge: "SRFax",
  category: "Communications",

  render(container, ctx = {}) {
    const s = getOSState();
    if (!s.faxState) {
      s.faxState = {
        activeTab: "inbox", // "inbox" | "send" | "sent" | "queue" | "audit"
        inbound: [...DEFAULT_INBOUND_FAXES],
        outbound: [...DEFAULT_OUTBOUND_FAXES],
        auditLogs: [...DEFAULT_AUDIT_LOGS],
        pagesUsed: 2840,
        quotaLimit: 5000,
        accountNumber: "SR-8849102-WI",
        callerId: "+1 (414) 555-0180",
      };
    }
    const fs = s.faxState;
    if (!fs.activeTab) fs.activeTab = "inbox";
    fs.pagesUsed = Number(fs.pagesUsed ?? 2840);
    fs.quotaLimit = Number(fs.quotaLimit ?? 5000);
    fs.accountNumber = fs.accountNumber || "SR-8849102-WI";
    fs.callerId = fs.callerId || "+1 (414) 555-0180";
    if (!Array.isArray(fs.inbound)) fs.inbound = [...DEFAULT_INBOUND_FAXES];
    if (!Array.isArray(fs.outbound)) fs.outbound = [...DEFAULT_OUTBOUND_FAXES];
    if (!Array.isArray(fs.auditLogs)) fs.auditLogs = [...DEFAULT_AUDIT_LOGS];
    const clientEntries = Object.values(s.ehrCrmRecords || {});
    const pendingInbound = (fs.inbound || []).filter((f) => !f.filedToEhr).length;

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <!-- SRFAX AUTHENTIC TOP HEADER STRIP -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid #cbd5e1;border-top:4px solid #0284c7">
          <div class="row between" style="flex-wrap:wrap;gap:12px;align-items:center">
            <div class="row" style="gap:12px;align-items:center">
              <div style="background:#0284c7;color:#fff;width:42px;height:42px;border-radius:8px;display:grid;place-items:center;font-weight:900;font-size:1.1rem;letter-spacing:-.5px">
                SR
              </div>
              <div>
                <div class="row" style="gap:8px;align-items:center">
                  <h2 style="margin:0;font-size:1.15rem;color:#0f172a;font-weight:700">SRFax Healthcare Cloud Faxing</h2>
                  <nord-badge variant="success">Active BAA</nord-badge>
                  <span class="chip info" style="font-size:.68rem">45 CFR § 164.530(c) Compliant</span>
                </div>
                <div class="muted tnum" style="font-size:.76rem;margin-top:2px">
                  Account: <strong>${fs.accountNumber}</strong> · Line / Caller ID: <strong>${fs.callerId}</strong> · Tier: <strong>Healthcare Enterprise HIPAA</strong>
                </div>
              </div>
            </div>

            <div class="row" style="gap:10px;align-items:center;flex-wrap:wrap">
              <!-- USAGE METER -->
              <div style="min-width:220px;background:#f8fafc;padding:8px 12px;border-radius:6px;border:1px solid #e2e8f0;font-size:.72rem">
                <div class="row between" style="margin-bottom:4px">
                  <span style="color:#475569;font-weight:600">Monthly Usage:</span>
                  <span class="tnum" style="font-weight:700;color:#0284c7">${fs.pagesUsed.toLocaleString()} / ${fs.quotaLimit.toLocaleString()} Pages</span>
                </div>
                <div style="height:6px;background:#e2e8f0;border-radius:3px;overflow:hidden">
                  <div style="width:${(fs.pagesUsed / fs.quotaLimit) * 100}%;height:100%;background:#0284c7;border-radius:3px"></div>
                </div>
                <div class="row between muted" style="font-size:.65rem;margin-top:4px">
                  <span>TLS 1.3 Transmission</span>
                  <span>FIPS 140-3 AES-256</span>
                </div>
              </div>

              <!-- GEAR CONFIGURATION BUTTON -->
              <button
                type="button"
                id="btn-srfax-configure-gear"
                title="Configure SRFax Settings"
                style="padding:8px 12px;font-size:.76rem;font-weight:600;background:#eff6ff;color:#0284c7;border:1px solid #bae6fd;border-radius:6px;cursor:pointer;display:inline-flex;align-items:center;gap:6px"
              >
                ${icon("settings")}&nbsp;Configure SRFax
              </button>
            </div>
          </div>

          <!-- SRFAX NAVIGATION TABS -->
          <div class="row" style="gap:6px;margin-top:14px;border-top:1px solid #e2e8f0;padding-top:10px;flex-wrap:wrap">
            <button
              class="nr-tab-btn ${fs.activeTab === "inbox" ? "active" : ""}"
              data-srfax-tab="inbox"
              style="padding:6px 14px;font-size:.75rem;font-weight:600;border-radius:6px;border:1px solid ${fs.activeTab === "inbox" ? "#0284c7" : "#cbd5e1"};background:${fs.activeTab === "inbox" ? "#0284c7" : "#fff"};color:${fs.activeTab === "inbox" ? "#fff" : "#334155"};cursor:pointer"
            >
              ${icon("doc")}&nbsp;Faxes Received (Inbox) ${pendingInbound > 0 ? `<span style="background:#ef4444;color:#fff;border-radius:999px;padding:1px 6px;font-size:.65rem;margin-left:4px">${pendingInbound}</span>` : ""}
            </button>
            <button
              class="nr-tab-btn ${fs.activeTab === "send" ? "active" : ""}"
              data-srfax-tab="send"
              style="padding:6px 14px;font-size:.75rem;font-weight:600;border-radius:6px;border:1px solid ${fs.activeTab === "send" ? "#0284c7" : "#cbd5e1"};background:${fs.activeTab === "send" ? "#0284c7" : "#fff"};color:${fs.activeTab === "send" ? "#fff" : "#334155"};cursor:pointer"
            >
              ${icon("send")}&nbsp;Send a Fax
            </button>
            <button
              class="nr-tab-btn ${fs.activeTab === "sent" ? "active" : ""}"
              data-srfax-tab="sent"
              style="padding:6px 14px;font-size:.75rem;font-weight:600;border-radius:6px;border:1px solid ${fs.activeTab === "sent" ? "#0284c7" : "#cbd5e1"};background:${fs.activeTab === "sent" ? "#0284c7" : "#fff"};color:${fs.activeTab === "sent" ? "#fff" : "#334155"};cursor:pointer"
            >
              ${icon("check")}&nbsp;Faxes Sent (${fs.outbound.length})
            </button>
            <button
              class="nr-tab-btn ${fs.activeTab === "queue" ? "active" : ""}"
              data-srfax-tab="queue"
              style="padding:6px 14px;font-size:.75rem;font-weight:600;border-radius:6px;border:1px solid ${fs.activeTab === "queue" ? "#0284c7" : "#cbd5e1"};background:${fs.activeTab === "queue" ? "#0284c7" : "#fff"};color:${fs.activeTab === "queue" ? "#fff" : "#334155"};cursor:pointer"
            >
              ${icon("clock")}&nbsp;Fax Queue &amp; Line Status
            </button>
            <button
              class="nr-tab-btn ${fs.activeTab === "audit" ? "active" : ""}"
              data-srfax-tab="audit"
              style="padding:6px 14px;font-size:.75rem;font-weight:600;border-radius:6px;border:1px solid ${fs.activeTab === "audit" ? "#0284c7" : "#cbd5e1"};background:${fs.activeTab === "audit" ? "#0284c7" : "#fff"};color:${fs.activeTab === "audit" ? "#fff" : "#334155"};cursor:pointer"
            >
              ${icon("shield")}&nbsp;HIPAA Audit Trail (${fs.auditLogs.length})
            </button>
            <button
              class="nr-tab-btn ${fs.activeTab === "config" ? "active" : ""}"
              data-srfax-tab="config"
              style="padding:6px 14px;font-size:.75rem;font-weight:600;border-radius:6px;border:1px solid ${fs.activeTab === "config" ? "#0284c7" : "#cbd5e1"};background:${fs.activeTab === "config" ? "#0284c7" : "#fff"};color:${fs.activeTab === "config" ? "#fff" : "#334155"};cursor:pointer"
            >
              ${icon("settings")}&nbsp;SRFax Settings
            </button>
          </div>
        </nord-card>

        <!-- TAB 1: INBOX -->
        ${fs.activeTab === "inbox" ? `
          <nord-card padding="m" style="background:#fff;border:1px solid #cbd5e1">
            <div class="row between" style="margin-bottom:12px;flex-wrap:wrap;gap:8px">
              <div>
                <h3 style="margin:0;font-size:.95rem;color:#0f172a">Inbound Faxes Received (${fs.inbound.length})</h3>
                <p class="muted" style="margin:2px 0 0;font-size:.72rem">Received via SRFax T.38 TLS Cloud Gateway · Auto-OCR &amp; HIPAA Integrity Verification</p>
              </div>
              <div class="row" style="gap:6px">
                <nord-button size="s" variant="plain" id="btn-refresh-srfax">${icon("route")}&nbsp;Check Line</nord-button>
              </div>
            </div>

            <div style="overflow-x:auto;border:1px solid #e2e8f0;border-radius:6px">
              <table style="width:100%;border-collapse:collapse;font-size:.75rem">
                <thead>
                  <tr style="background:#f8fafc;border-bottom:1px solid #cbd5e1;text-align:left">
                    <th style="padding:8px 10px;width:30px"><input type="checkbox" /></th>
                    <th style="padding:8px 10px">Date &amp; Time</th>
                    <th style="padding:8px 10px">Sender / Caller ID</th>
                    <th style="padding:8px 10px">Document Title</th>
                    <th style="padding:8px 10px">Patient / MID</th>
                    <th style="padding:8px 10px;text-align:center">Pages</th>
                    <th style="padding:8px 10px">Status</th>
                    <th style="padding:8px 10px;text-align:right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${fs.inbound.map((fax) => `
                    <tr style="border-bottom:1px solid #f1f5f9;background:${fax.filedToEhr ? "#ffffff" : "#f0fdf4"}">
                      <td style="padding:8px 10px"><input type="checkbox" /></td>
                      <td class="tnum" style="padding:8px 10px;color:#475569">${fax.receivedAt}</td>
                      <td style="padding:8px 10px">
                        <strong>${fax.from}</strong>
                      </td>
                      <td style="padding:8px 10px">
                        <strong>${fax.docType}</strong>
                        <div class="muted tnum" style="font-size:.68rem">Hash: <code>${(fax.hash || "0x8a41f92c10b8").slice(0, 12)}…</code></div>
                      </td>
                      <td style="padding:8px 10px">
                        <strong>${fax.clientName}</strong>
                      </td>
                      <td class="tnum" style="padding:8px 10px;text-align:center;font-weight:600">${fax.pages}</td>
                      <td style="padding:8px 10px">
                        <nord-badge variant="${fax.filedToEhr ? "success" : "warning"}">${fax.status}</nord-badge>
                      </td>
                      <td style="padding:8px 10px;text-align:right">
                        <div class="row" style="gap:4px;justify-content:flex-end">
                          <button
                            class="nr-sso-trigger-pill"
                            data-view-fax-pdf="${fax.id}"
                            data-file-name="${fax.fileName}"
                            data-doc-type="${fax.docType}"
                            data-file-hash="${fax.hash}"
                            style="padding:4px 8px;font-size:.72rem;background:#2563eb;color:#fff;border:none;border-radius:4px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;gap:3px"
                          >
                            ${icon("eye")}&nbsp;View PDF
                          </button>
                          ${!fax.filedToEhr ? `
                            <button
                              class="nr-sso-trigger-pill"
                              data-file-fax-ehr="${fax.id}"
                              style="padding:4px 8px;font-size:.72rem;background:#15803d;color:#fff;border:none;border-radius:4px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;gap:3px"
                            >
                              ${icon("check")}&nbsp;File to EHR
                            </button>
                          ` : `
                            <span class="chip success" style="font-size:.65rem">✓ In EHR</span>
                          `}
                        </div>
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          </nord-card>
        ` : ""}

        <!-- TAB 2: SEND A FAX -->
        ${fs.activeTab === "send" ? `
          <nord-card padding="m" style="background:#fff;border:1px solid #cbd5e1">
            <div class="row between" style="margin-bottom:12px;border-bottom:1px solid #e2e8f0;padding-bottom:10px">
              <div>
                <h3 style="margin:0;font-size:1rem;color:#0f172a">Compose &amp; Dispatch Encrypted Healthcare Fax</h3>
                <p class="muted" style="margin:2px 0 0;font-size:.72rem">Dispatched via SRFax T.38 Carrier Backbone with TLS 1.3 Transport &amp; Automatic Retry Daemon</p>
              </div>
              <nord-badge variant="highlight">FIPS 140-3 Encryption</nord-badge>
            </div>

            <form id="nr-srfax-send-form" style="display:flex;flex-direction:column;gap:12px">
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">
                <!-- SENDER & DESTINATION -->
                <div style="display:flex;flex-direction:column;gap:10px">
                  <div>
                    <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">SRFAX SENDER CALLER ID:</label>
                    <input class="nr-input" value="Heritage Health Services LLC (+1 414-555-0180)" readonly style="font-size:.76rem;width:100%;background:#f1f5f9" />
                  </div>

                  <div>
                    <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">PRESET HEALTHCARE DESTINATION:</label>
                    <select id="srfax-dest-preset" class="nr-input" style="font-size:.76rem;width:100%">
                      <option value="4146497000|Aurora Medical Group — Dr. Robert Chen|Aurora Health Care">Aurora Medical Group — Dr. Robert Chen (+1-414-649-7000)</option>
                      <option value="4148053666|Froedtert Hospital Medical Records|Froedtert & MCW">Froedtert Hospital Medical Records (+1-414-805-3666)</option>
                      <option value="6082218815|ForwardHealth Prior Authorization Unit|Wisconsin DHS">ForwardHealth Prior Authorization Unit (+1-608-221-8815)</option>
                      <option value="4142896880|Milwaukee County ADRC Case Management|Milwaukee County">Milwaukee County ADRC (+1-414-289-6880)</option>
                      <option value="custom">Other / Custom Fax Destination...</option>
                    </select>
                  </div>

                  <div style="display:grid;grid-template-columns:140px minmax(0,1fr);gap:8px">
                    <div>
                      <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">DESTINATION FAX #:</label>
                      <input id="srfax-dest-number" class="nr-input tnum" value="4146497000" placeholder="10-digit number" required style="font-size:.76rem;width:100%" />
                    </div>
                    <div>
                      <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">RECIPIENT CLINIC / NAME:</label>
                      <input id="srfax-dest-name" class="nr-input" value="Aurora Medical Group — Dr. Robert Chen" required style="font-size:.76rem;width:100%" />
                    </div>
                  </div>

                  <div>
                    <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">PATIENT / CLIENT CONTEXT:</label>
                    <select id="srfax-client-select" class="nr-input" style="font-size:.76rem;width:100%">
                      ${clientEntries.map((c) => `<option value="${c.clientId}">${c.name} (Medicaid MID: ${c.medicaidId || c.mid || "4490112940"})</option>`).join("")}
                    </select>
                  </div>
                </div>

                <!-- ATTACHMENT & COVER PAGE -->
                <div style="display:flex;flex-direction:column;gap:10px">
                  <div>
                    <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">ATTACH OFFICIAL STATUTORY RECORD FROM EHR VAULT:</label>
                    <select id="srfax-attachment-select" class="nr-input" style="font-size:.76rem;width:100%">
                      <option value="F-11018">ForwardHealth PA/RF (Form F-11018) — Filled & Sealed</option>
                      <option value="CMS-485">CMS-485 Plan of Care & Certification — Filled & Signed</option>
                      <option value="F-11133">Wisconsin PCST F-11133 Screening Tool — 160 Units Authorized</option>
                      <option value="F-82009">Wisconsin DHS F-82009 HIPAA ROI Authorization — Executed</option>
                      <option value="F-11134">Provider Acknowledgement F-11134 Attestation</option>
                      <option value="F-11049">Client Rights & Informed Consent Agreement (F-11049)</option>
                    </select>
                  </div>

                  <div class="row" style="gap:6px">
                    <button type="button" id="btn-srfax-preview-attachment" style="padding:6px 12px;font-size:.74rem;background:#eff6ff;color:#1d4ed8;border:1px solid #93c5fd;border-radius:6px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;gap:4px">
                      ${icon("eye")}&nbsp;Preview Attached Official PDF
                    </button>
                    <span class="muted" style="font-size:.68rem">Autofilled with live clinical chart data</span>
                  </div>

                  <div style="padding:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px">
                    <label style="display:flex;align-items:center;gap:6px;font-size:.74rem;font-weight:700;color:#0f172a;cursor:pointer">
                      <input type="checkbox" id="srfax-cover-toggle" checked />
                      Include Standard SRFax HIPAA BAA Compliant Cover Page
                    </label>
                    <div style="margin-top:6px;font-size:.66rem;color:#64748b;line-height:1.4">
                      <strong>MANDATORY STATUTORY NOTICE:</strong> This facsimile contains CONFIDENTIAL and PRIVILEGED healthcare information under 45 CFR § 164.530(c) and Wis. Stat. § 146.82. Unauthorized disclosure, copying, or review is strictly prohibited.
                    </div>
                  </div>

                  <div>
                    <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">COVER PAGE SUBJECT &amp; CLINICAL INSTRUCTIONS:</label>
                    <textarea id="srfax-cover-notes" class="nr-input" rows="2" style="font-size:.74rem;width:100%">URGENT ATTN: Medical Records / Ordering MD. Please return signed Face-to-Face encounter documentation to expedite Medicaid Personal Care Worker service authorization.</textarea>
                  </div>
                </div>
              </div>

              <!-- TRANSMISSION QUALITY & SUBMISSION STRIP -->
              <div class="row between" style="border-top:1px solid #e2e8f0;padding-top:12px;flex-wrap:wrap;gap:10px;align-items:center">
                <div class="row" style="gap:12px;font-size:.72rem;color:#475569">
                  <span><strong>Quality:</strong> Superfine (300 DPI)</span>
                  <span><strong>Retries:</strong> 3 Attempts (5m spacing)</span>
                  <span><strong>Receipt:</strong> Email confirmation enabled</span>
                </div>
                <nord-button type="submit" variant="primary">
                  ${icon("send")}&nbsp;Dispatch Encrypted Cloud Fax via SRFax
                </nord-button>
              </div>
            </form>
          </nord-card>
        ` : ""}

        <!-- TAB 3: SENT OUTBOX -->
        ${fs.activeTab === "sent" ? `
          <nord-card padding="m" style="background:#fff;border:1px solid #cbd5e1">
            <div class="row between" style="margin-bottom:12px">
              <div>
                <h3 style="margin:0;font-size:.95rem;color:#0f172a">Faxes Sent / Outbox Transmission Ledger (${fs.outbound.length})</h3>
                <p class="muted" style="margin:2px 0 0;font-size:.72rem">All transmissions cryptographically sealed with carrier delivery confirmations (T.38 DIS / CFR receipts)</p>
              </div>
            </div>

            <div style="overflow-x:auto;border:1px solid #e2e8f0;border-radius:6px">
              <table style="width:100%;border-collapse:collapse;font-size:.75rem">
                <thead>
                  <tr style="background:#f8fafc;border-bottom:1px solid #cbd5e1;text-align:left">
                    <th style="padding:8px 10px">Dispatched</th>
                    <th style="padding:8px 10px">Destination &amp; Clinic</th>
                    <th style="padding:8px 10px">Document Transmitted</th>
                    <th style="padding:8px 10px">Patient</th>
                    <th style="padding:8px 10px;text-align:center">Pages</th>
                    <th style="padding:8px 10px">Duration</th>
                    <th style="padding:8px 10px">Carrier Status</th>
                    <th style="padding:8px 10px;text-align:right">Receipt &amp; PDF</th>
                  </tr>
                </thead>
                <tbody>
                  ${fs.outbound.map((out) => `
                    <tr style="border-bottom:1px solid #f1f5f9">
                      <td class="tnum" style="padding:8px 10px;color:#475569">${out.sentAt}</td>
                      <td style="padding:8px 10px">
                        <strong>${out.to}</strong>
                      </td>
                      <td style="padding:8px 10px">
                        <strong>${out.docType}</strong>
                        <div class="muted tnum" style="font-size:.68rem"><code>${(out.hash || "0x9e88c1441d").slice(0, 12)}…</code></div>
                      </td>
                      <td style="padding:8px 10px">${out.clientName}</td>
                      <td class="tnum" style="padding:8px 10px;text-align:center;font-weight:600">${out.pages}</td>
                      <td class="tnum" style="padding:8px 10px;color:#475569">${out.duration || "1m 30s"}</td>
                      <td style="padding:8px 10px">
                        <nord-badge variant="success">${out.status}</nord-badge>
                      </td>
                      <td style="padding:8px 10px;text-align:right">
                        <div class="row" style="gap:4px;justify-content:flex-end">
                          <button
                            class="nr-sso-trigger-pill"
                            data-view-sent-pdf="${out.fileId || 'F-11018'}"
                            style="padding:4px 8px;font-size:.72rem;background:#2563eb;color:#fff;border:none;border-radius:4px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;gap:3px"
                          >
                            ${icon("eye")}&nbsp;View PDF
                          </button>
                          <button
                            class="nr-sso-trigger-pill"
                            data-srfax-receipt="${out.id}"
                            style="padding:4px 8px;font-size:.72rem;background:#f8fafc;color:#0f172a;border:1px solid #cbd5e1;border-radius:4px;cursor:pointer;display:inline-flex;align-items:center;gap:3px"
                          >
                            ${icon("doc")}&nbsp;Receipt
                          </button>
                        </div>
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          </nord-card>
        ` : ""}

        <!-- TAB 4: QUEUE & LINE STATUS -->
        ${fs.activeTab === "queue" ? `
          <nord-card padding="m" style="background:#fff;border:1px solid #cbd5e1">
            <div class="row between" style="margin-bottom:12px">
              <div>
                <h3 style="margin:0;font-size:.95rem;color:#0f172a">SRFax Line Status &amp; Real-Time Transmission Queue</h3>
                <p class="muted" style="margin:2px 0 0;font-size:.72rem">SIP Trunk T.38 Protocol Engine · 2 Channels Available · 0 Errors</p>
              </div>
              <nord-badge variant="success">All Channels Healthy</nord-badge>
            </div>

            <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:14px">
              <div style="padding:12px;border:1px solid #e2e8f0;border-radius:6px;background:#f8fafc">
                <span style="font-size:.68rem;font-weight:700;color:#64748b;text-transform:uppercase">PRIMARY CARRIER CHANNEL</span>
                <div style="font-size:1.1rem;font-weight:700;color:#15803d;margin-top:2px">Online · Idle</div>
                <div class="muted" style="font-size:.7rem;margin-top:2px">Baud Rate: 14,400 V.17 / T.38</div>
              </div>
              <div style="padding:12px;border:1px solid #e2e8f0;border-radius:6px;background:#f8fafc">
                <span style="font-size:.68rem;font-weight:700;color:#64748b;text-transform:uppercase">SECONDARY CHANNEL</span>
                <div style="font-size:1.1rem;font-weight:700;color:#15803d;margin-top:2px">Standby · Ready</div>
                <div class="muted" style="font-size:.7rem;margin-top:2px">Failover Route: TLS Encrypted</div>
              </div>
              <div style="padding:12px;border:1px solid #e2e8f0;border-radius:6px;background:#f8fafc">
                <span style="font-size:.68rem;font-weight:700;color:#64748b;text-transform:uppercase">SUCCESS RATE</span>
                <div class="tnum" style="font-size:1.1rem;font-weight:700;color:#0284c7;margin-top:2px">99.8% (Last 30 Days)</div>
                <div class="muted" style="font-size:.7rem;margin-top:2px">Zero dropped connections</div>
              </div>
            </div>

            <div style="padding:16px;border:1px dashed #cbd5e1;border-radius:6px;text-align:center;background:#f8fafc;color:#64748b;font-size:.78rem">
              ${icon("check")}&nbsp;No faxes currently in transmitting queue. Line is clear and ready for immediate dispatch.
            </div>
          </nord-card>
        ` : ""}

        <!-- TAB 5: AUDIT LOG -->
        ${fs.activeTab === "audit" ? `
          <nord-card padding="m" style="background:#fff;border:1px solid #cbd5e1">
            <div class="row between" style="margin-bottom:12px">
              <div>
                <h3 style="margin:0;font-size:.95rem;color:#0f172a">HIPAA Cloud Fax Security Audit Log (45 CFR § 164.312(b))</h3>
                <p class="muted" style="margin:2px 0 0;font-size:.72rem">Immutable audit trail of all access, transmission, download, and EHR vault filing events</p>
              </div>
              <nord-badge variant="neutral">Tamper-Proof Log</nord-badge>
            </div>

            <div style="display:flex;flex-direction:column;gap:8px">
              ${fs.auditLogs.map((log) => `
                <div style="padding:8px 12px;border:1px solid #e2e8f0;border-radius:6px;background:#f8fafc;display:flex;justify-content:space-between;align-items:center;font-size:.74rem">
                  <div>
                    <div class="row" style="gap:6px;align-items:center">
                      <span class="chip info" style="font-size:.65rem;font-family:monospace">${log.action}</span>
                      <strong style="color:#0f172a">${log.actor}</strong>
                      <span class="muted tnum" style="font-size:.68rem">(${log.ip})</span>
                    </div>
                    <div style="color:#475569;margin-top:3px">${log.detail}</div>
                  </div>
                  <span class="muted tnum" style="font-size:.7rem">${log.time}</span>
                </div>
              `).join("")}
            </div>
          </nord-card>
        ` : ""}

        <!-- TAB 6: SRFAX IN-PLACE CONFIGURATION -->
        ${fs.activeTab === "config" ? `
          <nord-card padding="m" style="background:#fff;border:1px solid #cbd5e1">
            <div class="row between" style="border-bottom:1px solid #e2e8f0;padding-bottom:12px;margin-bottom:14px">
              <div>
                <h3 style="margin:0 0 4px;font-size:1.05rem;color:#0f172a;display:flex;align-items:center;gap:8px">
                  <span style="color:#0284c7">${icon("settings")}</span>
                  SRFax Cloud Gateway In-Place Configuration
                </h3>
                <p class="muted" style="margin:0;font-size:.76rem;color:#475569">
                  Configure direct carrier T.38 TLS 1.3 transmission, account billing quota, and automatic EHR vault routing.
                </p>
              </div>
              <nord-badge variant="success">Active BAA Sealed</nord-badge>
            </div>

            <form id="nr-inplace-srfax-form" style="display:flex;flex-direction:column;gap:12px">
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">
                <div>
                  <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">SRFAX ACCOUNT NUMBER:</label>
                  <input id="inp-srfax-acc" class="nr-input tnum" value="${fs.accountNumber}" required style="font-size:.76rem;width:100%" />
                </div>
                <div>
                  <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">PRIMARY CALLER ID / FAX LINE:</label>
                  <input id="inp-srfax-cid" class="nr-input tnum" value="${fs.callerId}" required style="font-size:.76rem;width:100%" />
                </div>
              </div>

              <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px">
                <div>
                  <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">CARRIER PROTOCOL:</label>
                  <select class="nr-input" style="font-size:.76rem;width:100%">
                    <option value="t38_tls" selected>T.38 over TLS 1.3 (Recommended / HIPAA)</option>
                    <option value="v17">V.17 Super G3 (14,400 bps)</option>
                  </select>
                </div>
                <div>
                  <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">DEFAULT RESOLUTION:</label>
                  <select class="nr-input" style="font-size:.76rem;width:100%">
                    <option value="superfine" selected>Superfine (300 x 300 DPI)</option>
                    <option value="fine">Fine (200 x 200 DPI)</option>
                    <option value="standard">Standard (200 x 100 DPI)</option>
                  </select>
                </div>
                <div>
                  <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">MONTHLY QUOTA LIMIT:</label>
                  <input class="nr-input tnum" type="number" value="${fs.quotaLimit}" style="font-size:.76rem;width:100%" />
                </div>
              </div>

              <div style="padding:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px">
                <label style="display:flex;align-items:center;gap:6px;font-size:.74rem;font-weight:700;color:#0f172a;cursor:pointer">
                  <input type="checkbox" checked /> Enforce Mandatory HIPAA BAA Statutory Cover Sheet on All Transmissions
                </label>
                <div class="muted" style="margin-top:4px;font-size:.68rem">
                  Under 45 CFR § 164.530(c) and Wis. Stat. § 146.82, personal care and home health medical records require statutory warning notices on all facsimile cover sheets.
                </div>
              </div>

              <div class="row between" style="margin-top:6px;border-top:1px solid #e2e8f0;padding-top:12px;flex-wrap:wrap;gap:10px">
                <button
                  type="button"
                  id="btn-test-srfax-inplace"
                  style="padding:6px 14px;font-size:.75rem;background:#0284c7;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;gap:4px"
                >
                  ${icon("sparkles")}&nbsp;Test SRFax Connection
                </button>
                <nord-button type="submit" variant="primary" size="s">
                  ${icon("check")}&nbsp;Save SRFax Configuration
                </nord-button>
              </div>
            </form>
          </nord-card>
        ` : ""}
      </div>
    `;

    // -------------------------------------------------------------------------
    // EVENT HANDLERS
    // -------------------------------------------------------------------------

    // Toggle Gear Button to Config Tab
    const gearBtn = container.querySelector("#btn-srfax-configure-gear");
    if (gearBtn) {
      gearBtn.onclick = () => {
        fs.activeTab = fs.activeTab === "config" ? "inbox" : "config";
        updateOSState((st) => {
          if (!st.faxState) st.faxState = {};
          st.faxState.activeTab = fs.activeTab;
        });
        this.render(container, ctx);
      };
    }

    // In-place save
    const inplaceForm = container.querySelector("#nr-inplace-srfax-form");
    if (inplaceForm) {
      inplaceForm.onsubmit = (e) => {
        e.preventDefault();
        const acc = container.querySelector("#inp-srfax-acc").value.trim();
        const cid = container.querySelector("#inp-srfax-cid").value.trim();
        updateOSState((st) => {
          if (!st.faxState) st.faxState = fs;
          st.faxState.accountNumber = acc;
          st.faxState.callerId = cid;
          st.faxState.activeTab = "inbox";
        }, {
          app: "Agency OS",
          tool: "save_srfax_settings",
          status: "PERMITTED",
          detail: `Configured SRFax settings: Account ${acc}, Caller ID ${cid}.`,
        });
        showToast("SRFax Cloud settings saved successfully!", "success");
        this.render(container, ctx);
      };
    }

    const testInplaceBtn = container.querySelector("#btn-test-srfax-inplace");
    if (testInplaceBtn) {
      testInplaceBtn.onclick = () => {
        showToast("SRFax Cloud Carrier ping verified: 200 OK (RTT: 42ms · TLS 1.3 Active).", "success");
      };
    }

    // Tab switcher
    container.querySelectorAll("[data-srfax-tab]").forEach((btn) => {
      btn.onclick = () => {
        const tab = btn.getAttribute("data-srfax-tab");
        updateOSState((st) => {
          if (!st.faxState) st.faxState = {};
          st.faxState.activeTab = tab;
        });
        this.render(container, ctx);
      };
    });

    // View Inbound PDF in Viewer
    container.querySelectorAll("[data-view-fax-pdf]").forEach((btn) => {
      btn.onclick = () => {
        const faxId = btn.getAttribute("data-view-fax-pdf");
        const fileName = btn.getAttribute("data-file-name");
        const docType = btn.getAttribute("data-doc-type");
        const fileHash = btn.getAttribute("data-file-hash");
        viewVaultPdf(faxId, fileName, docType, fileHash);
      };
    });

    // View Sent PDF
    container.querySelectorAll("[data-view-sent-pdf]").forEach((btn) => {
      btn.onclick = () => {
        const formId = btn.getAttribute("data-view-sent-pdf");
        viewFormPdf(formId, "c-arthur");
      };
    });

    // File Fax Directly into EHR Vault
    container.querySelectorAll("[data-file-fax-ehr]").forEach((btn) => {
      btn.onclick = () => {
        const faxId = btn.getAttribute("data-file-fax-ehr");
        const fax = fs.inbound.find((f) => f.id === faxId);
        if (fax) {
          const clientId = fax.clientId || "c-arthur";
          const nowStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          updateOSState((st) => {
            fax.filedToEhr = true;
            fax.status = "Filed to EHR";
            if (!st.faxState) st.faxState = fs;
            if (!st.faxState.auditLogs) st.faxState.auditLogs = [];
            st.faxState.auditLogs.unshift({
              time: `Today ${nowStr}`,
              actor: "Rachel Green, RN",
              action: "EHR_VAULT_ATTACHMENT",
              detail: `Filed inbound eFax ${fax.id} (${fax.docType}) into ${fax.clientName}'s EHR Vault.`,
              ip: "192.168.1.84",
            });

            // Add into patient's saved files
            if (st.ehrCrmRecords && st.ehrCrmRecords[clientId]) {
              const rec = st.ehrCrmRecords[clientId];
              if (!rec.savedFiles) rec.savedFiles = [];
              rec.savedFiles.unshift({
                id: fax.id,
                name: fax.fileName || `${fax.docType.replace(/\s+/g, "_")}.pdf`,
                type: fax.docType,
                size: `${fax.pages * 140} KB`,
                uploadedAt: `Today ${nowStr}`,
                status: "Sealed in EHR",
                hash: fax.hash || "0x8a41f92c10b88e10",
                verified: true,
              });
            }
          }, {
            app: "Agency OS",
            tool: "file_efax_to_ehr",
            status: "PERMITTED",
            detail: `Filed inbound eFax ${fax.id} directly into ${fax.clientName}'s EHR Vault.`,
          });

          showToast(`Inbound eFax ${fax.id} successfully cryptographically filed into ${fax.clientName}'s EHR Document Vault!`, "success");
          this.render(container, ctx);
        }
      };
    });

    // Preset selector in Compose Fax
    const presetSelect = container.querySelector("#srfax-dest-preset");
    if (presetSelect) {
      presetSelect.onchange = (e) => {
        const val = e.target.value;
        if (val !== "custom") {
          const [num, name] = val.split("|");
          const numInput = container.querySelector("#srfax-dest-number");
          const nameInput = container.querySelector("#srfax-dest-name");
          if (numInput) numInput.value = num;
          if (nameInput) nameInput.value = name;
        }
      };
    }

    // Preview Attachment Button in Compose Fax
    const previewAttachBtn = container.querySelector("#btn-srfax-preview-attachment");
    if (previewAttachBtn) {
      previewAttachBtn.onclick = () => {
        const formId = container.querySelector("#srfax-attachment-select")?.value || "F-11018";
        const clientSel = container.querySelector("#srfax-client-select");
        const clientId = clientSel ? clientSel.value : "c-arthur";
        viewFormPdf(formId, clientId);
      };
    }

    // View Transmission Receipt
    container.querySelectorAll("[data-srfax-receipt]").forEach((btn) => {
      btn.onclick = () => {
        const outId = btn.getAttribute("data-srfax-receipt");
        const out = fs.outbound.find((o) => o.id === outId);
        if (out) {
          alert(`=== SRFAX OFFICIAL CARRIER TRANSMISSION RECEIPT ===\nTransmission ID: ${out.id}\nDestination: ${out.to}\nDocument: ${out.docType}\nPages: ${out.pages}\nDuration: ${out.duration || "1m 18s"}\nTimestamp: ${out.sentAt}\nCarrier Protocol: T.38 / V.17 (14,400 bps)\nCarrier Response: 200 OK (Remote Terminal Verified)\nIntegrity Hash: ${out.hash}\nHIPAA Attestation: Encrypted in transit under 45 CFR § 164.530(c).`);
        }
      };
    });

    // Send Fax Form Submission
    const sendForm = container.querySelector("#nr-srfax-send-form");
    if (sendForm) {
      sendForm.onsubmit = (e) => {
        e.preventDefault();
        const destNum = container.querySelector("#srfax-dest-number").value.trim();
        const destName = container.querySelector("#srfax-dest-name").value.trim();
        const clientSel = container.querySelector("#srfax-client-select");
        const clientName = clientSel ? clientSel.options[clientSel.selectedIndex].text.split(" (")[0] : "Arthur Kowalski";
        const formId = container.querySelector("#srfax-attachment-select").value;
        const nowStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        const newHash = "0x" + Math.random().toString(16).slice(2, 12) + "7f81";

        const docTitles = {
          "F-11018": "ForwardHealth PA/RF (Form F-11018)",
          "CMS-485": "CMS-485 Plan of Care & Certification",
          "F-11133": "Wisconsin PCST F-11133 Screening Tool",
          "F-82009": "Wisconsin DHS F-82009 HIPAA ROI Authorization",
          "F-11134": "Provider Acknowledgement F-11134 Attestation",
          "F-11049": "Client Rights Agreement (F-11049)",
        };

        const newOutbound = {
          id: `fax-out-${Date.now().toString(36)}`,
          to: `${destName} (+1-${destNum.slice(0,3)}-${destNum.slice(3,6)}-${destNum.slice(6)})`,
          toNumber: destNum,
          docType: docTitles[formId] || formId,
          clientName,
          pages: 3,
          sentAt: `Today ${nowStr}`,
          duration: "1m 24s",
          status: "Delivered (OK 200)",
          hash: newHash,
          fileId: formId,
          fileName: `${formId}_${clientName.replace(/\s+/g, '_')}_Sealed.pdf`,
        };

        updateOSState((st) => {
          if (!st.faxState) st.faxState = fs;
          st.faxState.outbound.unshift(newOutbound);
          st.faxState.pagesUsed += 3;
          st.faxState.activeTab = "sent";
          if (!st.faxState.auditLogs) st.faxState.auditLogs = [];
          st.faxState.auditLogs.unshift({
            time: `Today ${nowStr}`,
            actor: "Rachel Green, RN",
            action: "OUTBOUND_FAX_DISPATCHED",
            detail: `Dispatched ${newOutbound.docType} (${newOutbound.pages} pages) to ${newOutbound.to}. Carrier ACK 200 OK.`,
            ip: "192.168.1.84",
          });
        }, {
          app: "Agency OS",
          tool: "dispatch_srfax_cloud_fax",
          status: "PERMITTED",
          detail: `Dispatched ${newOutbound.docType} to ${destName} via SRFax Healthcare Cloud.`,
        });

        showToast(`Fax successfully transmitted to ${destName} via SRFax Cloud! Carrier receipt OK 200.`, "success");
        this.render(container, ctx);
      };
    }
  },
};
