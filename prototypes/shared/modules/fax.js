// Module: eFax Cloud Center
// Dedicated module for HIPAA-compliant inbound and outbound clinical eFax transmissions.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";

const DEFAULT_INBOUND_FAXES = [
  {
    id: "fax-in-01",
    from: "Froedtert Hospital Discharge Planning (+1-414-805-3666)",
    docType: "Hospital Discharge Summary & Orders",
    clientName: "Arthur Kowalski",
    clientId: "c-arthur",
    pages: 4,
    receivedAt: "Today 08:14 AM",
    status: "Pending Filing",
    filedToEhr: false,
  },
  {
    id: "fax-in-02",
    from: "Aurora Medical Group — Dr. Sarah Chen Clinic (+1-414-649-6000)",
    docType: "Signed 30-Day Physician Face-to-Face (F2F) Attestation",
    clientName: "Arthur Kowalski",
    clientId: "c-arthur",
    pages: 2,
    receivedAt: "Yesterday 04:32 PM",
    status: "Filed to EHR",
    filedToEhr: true,
    hash: "sha256:7f4a...e109",
  },
  {
    id: "fax-in-03",
    from: "ForwardHealth Prior Authorization Unit (+1-608-221-8815)",
    docType: "F-11018 PA Notice of Decision (APPROVED 40 hrs/wk T1019)",
    clientName: "Eleanor Vance",
    clientId: "c-eleanor",
    pages: 3,
    receivedAt: "Yesterday 11:20 AM",
    status: "Filed to EHR",
    filedToEhr: true,
    hash: "sha256:3c81...a94b",
  },
];

const DEFAULT_OUTBOUND_FAXES = [
  {
    id: "fax-out-01",
    to: "Aurora St. Luke's Medical Records (+1-414-649-7000)",
    docType: "HIPAA ROI (DHS F-82009) Medical Records Request",
    clientName: "Arthur Kowalski",
    pages: 2,
    sentAt: "Today 07:45 AM",
    status: "Delivered (OK 200)",
  },
  {
    id: "fax-out-02",
    to: "ForwardHealth PA Committee (+1-608-221-8815)",
    docType: "ForwardHealth PA/RF F-11018 + CMS-485 Packet",
    clientName: "Arthur Kowalski",
    pages: 12,
    sentAt: "Nov 6, 2026 02:15 PM",
    status: "Delivered (OK 200)",
  },
];

export default {
  id: "fax",
  tabId: "fax",
  label: "eFax Center",
  shortLabel: "HIPAA Cloud Fax · Send & Receive Clinic Records",
  icon: "printer",
  badge: "Active",
  category: "Communications",
  render(container, ctx = {}) {
    const s = getOSState();
    if (!s.faxState) {
      s.faxState = {
        inbound: [...DEFAULT_INBOUND_FAXES],
        outbound: [...DEFAULT_OUTBOUND_FAXES],
      };
    }
    const clientEntries = Object.values(s.ehrCrmRecords || {});

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <!-- Top Status Card -->
        <nord-card padding="m">
          <div class="row between" style="flex-wrap:wrap;gap:10px">
            <div>
              <span class="badge-ai">${icon("printer")} Dedicated HIPAA Cloud eFax Service</span>
              <h2 style="margin:4px 0 2px;font-size:1.2rem">
                Agency eFax Line: +1 (414) 555-0180 · Direct T.38 TLS 1.3 Ingestion
              </h2>
              <p class="muted" style="margin:0;font-size:.78rem">
                Inbound hospital discharge orders, signed physician Face-to-Face attestations, and ForwardHealth PA decisions auto-route with 1-click filing into the Client EHR Vault.
              </p>
            </div>
            <div class="row" style="gap:8px">
              <nord-badge variant="success">T.38 Secure Cloud Fax Online</nord-badge>
              <nord-badge variant="highlight">HIPAA BAA Sealed</nord-badge>
            </div>
          </div>
        </nord-card>

        <div class="grid cols-2" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">
          <!-- Inbound Fax Queue -->
          <nord-card padding="m">
            <div class="row between" style="margin-bottom:10px">
              <span class="badge-ai">${icon("doc")} Inbound Fax Queue (${s.faxState.inbound.length})</span>
              <nord-badge variant="success">Auto-OCR &amp; Verification</nord-badge>
            </div>

            <div style="display:flex;flex-direction:column;gap:9px;max-height:460px;overflow-y:auto">
              ${s.faxState.inbound.map((fax) => `
                <div style="padding:10px;border:1px solid var(--n-color-border,#d5d9de);border-radius:7px;background:var(--n-color-surface,#fff);font-size:.76rem">
                  <div class="row between">
                    <strong>${fax.docType}</strong>
                    <nord-badge variant="${fax.filedToEhr ? "success" : "warning"}">${fax.status}</nord-badge>
                  </div>
                  <div class="muted" style="margin:4px 0">
                    <strong>From:</strong> ${fax.from}<br/>
                    <strong>Client:</strong> ${fax.clientName} · <strong>Pages:</strong> ${fax.pages} · <span class="tnum">${fax.receivedAt}</span>
                  </div>
                  <div class="row between" style="margin-top:6px">
                    <span class="tnum" style="font-size:.7rem;color:${fax.filedToEhr ? "var(--clock-ok)" : "var(--n-color-text-weaker)"}">
                      ${fax.filedToEhr ? `✓ Filed into EHR (${fax.hash})` : "Awaiting Chart Review"}
                    </span>
                    ${!fax.filedToEhr ? `
                      <nord-button size="s" variant="primary" data-file-fax="${fax.id}">
                        ${icon("check")}&nbsp;File Directly to EHR
                      </nord-button>
                    ` : `
                      <nord-badge variant="neutral">Sealed in EHR</nord-badge>
                    `}
                  </div>
                </div>
              `).join("")}
            </div>
          </nord-card>

          <!-- Outbound eFax Dispatcher -->
          <nord-card padding="m">
            <div class="row between" style="margin-bottom:10px">
              <span class="badge-ai">${icon("send")} Send Outbound Clinical eFax</span>
              <nord-badge variant="neutral">${s.faxState.outbound.length} Dispatched</nord-badge>
            </div>

            <form id="nr-send-fax-form" style="padding:12px;border:1px solid var(--n-color-border,#d5d9de);border-radius:7px;background:var(--n-color-background,#f4f5f7);display:flex;flex-direction:column;gap:8px">
              <div>
                <label style="font-size:.72rem;font-weight:600;display:block;margin-bottom:3px">Select Patient / Client:</label>
                <select id="fax-client-id" class="nr-input" style="font-size:.76rem;width:100%">
                  ${clientEntries.map((c) => `<option value="${c.clientId}">${c.name} (Medicaid ID: ${c.medicaidId || c.mid || "4490112940"})</option>`).join("")}
                </select>
              </div>

              <div>
                <label style="font-size:.72rem;font-weight:600;display:block;margin-bottom:3px">Recipient Clinic / Hospital Fax Destination:</label>
                <select id="fax-dest-select" class="nr-input" style="font-size:.76rem;width:100%">
                  <option value="Aurora Medical Group — Dr. Sarah Chen (+1-414-649-6000)">Aurora Medical Group — Dr. Sarah Chen (+1-414-649-6000)</option>
                  <option value="Froedtert Hospital Medical Records (+1-414-805-3666)">Froedtert Hospital Medical Records (+1-414-805-3666)</option>
                  <option value="Milwaukee County ADRC (+1-414-289-6880)">Milwaukee County ADRC (+1-414-289-6880)</option>
                  <option value="ForwardHealth Prior Authorization Unit (+1-608-221-8815)">ForwardHealth Prior Authorization Unit (+1-608-221-8815)</option>
                </select>
              </div>

              <div>
                <label style="font-size:.72rem;font-weight:600;display:block;margin-bottom:3px">Clinical Packet to Transmit:</label>
                <select id="fax-doc-type" class="nr-input" style="font-size:.76rem;width:100%">
                  <option value="HIPAA ROI (DHS F-82009) — Medical Records Request">HIPAA ROI (DHS F-82009) — Medical Records Request</option>
                  <option value="Physician 30-Day Face-to-Face (F2F) Order Attestation Form">Physician 30-Day Face-to-Face (F2F) Order Form</option>
                  <option value="ForwardHealth PA/RF F-11018 + Clinical Attachment">ForwardHealth PA/RF F-11018 + Clinical Attachment</option>
                  <option value="CMS-485 Home Health Plan of Care Recertification">CMS-485 Home Health Plan of Care Recertification</option>
                </select>
              </div>

              <div>
                <label style="font-size:.72rem;font-weight:600;display:block;margin-bottom:3px">Cover Sheet Urgent Note / Instructions:</label>
                <textarea id="fax-notes" class="nr-input" rows="2" style="font-size:.76rem;width:100%">URGENT ATTN: Medical Records / Ordering MD. Please return signed Face-to-Face encounter documentation to expedite Medicaid Personal Care Worker service authorization.</textarea>
              </div>

              <nord-button type="submit" variant="primary" style="margin-top:4px">
                ${icon("send")}&nbsp;Transmit Outbound eFax
              </nord-button>
            </form>

            <div style="margin-top:12px">
              <strong style="font-size:.75rem;display:block;margin-bottom:6px">Recent Outbound Transmissions:</strong>
              <div style="display:flex;flex-direction:column;gap:6px;max-height:160px;overflow-y:auto">
                ${s.faxState.outbound.map((out) => `
                  <div style="padding:6px 8px;border:1px solid var(--n-color-border,#d5d9de);border-radius:5px;font-size:.72rem;background:var(--n-color-surface,#fff);display:flex;justify-content:space-between;align-items:center">
                    <div>
                      <strong>${out.to}</strong><br/>
                      <span class="muted">${out.docType} (${out.clientName}) · ${out.sentAt}</span>
                    </div>
                    <nord-badge variant="success">${out.status}</nord-badge>
                  </div>
                `).join("")}
              </div>
            </div>
          </nord-card>
        </div>
      </div>
    `;

    // Wire filing button
    container.querySelectorAll("[data-file-fax]").forEach((b) => {
      b.onclick = () => {
        const faxId = b.getAttribute("data-file-fax");
        const fax = s.faxState.inbound.find((f) => f.id === faxId);
        if (fax) {
          fax.filedToEhr = true;
          fax.status = "Filed to EHR";
          fax.hash = `sha256:${Math.random().toString(16).slice(2, 6)}...${Math.random().toString(16).slice(2, 6)}`;
          updateOSState((draft) => {
            draft.faxState = s.faxState;
          });
          this.render(container, ctx);
        }
      };
    });

    // Wire outbound send
    const form = container.querySelector("#nr-send-fax-form");
    if (form) {
      form.onsubmit = (e) => {
        e.preventDefault();
        const clientSel = container.querySelector("#fax-client-id");
        const clientName = clientSel ? clientSel.options[clientSel.selectedIndex].text.split(" (")[0] : "Arthur Kowalski";
        const dest = container.querySelector("#fax-dest-select").value;
        const doc = container.querySelector("#fax-doc-type").value;
        const newFax = {
          id: `fax-out-${Date.now()}`,
          to: dest,
          docType: doc,
          clientName,
          pages: Math.floor(Math.random() * 4) + 1,
          sentAt: "Just now",
          status: "Delivered (OK 200)",
        };
        s.faxState.outbound.unshift(newFax);
        updateOSState((draft) => {
          draft.faxState = s.faxState;
        });
        this.render(container, ctx);
      };
    }
  },
};
