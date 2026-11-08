// Module: HIPAA Secure Email
// Dedicated module for encrypted clinical and payer email communications.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";

const DEFAULT_EMAILS = [
  {
    id: "mail-01",
    from: "milwaukee.adrc@wisconsin.gov",
    fromName: "Milwaukee County ADRC Case Mgmt",
    subject: "Arthur Kowalski — Annual Personal Care Benefit Redetermination Complete",
    date: "Today 08:30 AM",
    unread: true,
    client: "Arthur Kowalski",
    body: "Please be advised that Arthur Kowalski's Medicaid LTC redetermination is complete. The annual review confirms ongoing eligibility for Title XIX Medicaid Personal Care Services at 40 hours/week. Prior authorization packet has been approved through Nov 2027.",
  },
  {
    id: "mail-02",
    from: "forwardhealth.edi@forwardhealth.wi.gov",
    fromName: "ForwardHealth EDI Trading Partner Portal",
    subject: "TA1 / 999 Functional Acknowledgment ACCEPTED (Batch #44910-2026-11)",
    date: "Yesterday 05:12 PM",
    unread: false,
    client: "All Claimants",
    body: "Your 837P Health Care Claim batch #44910-2026-11 containing 14 electronic personal care service claims was accepted with zero syntax errors. Remittance Advice (835) will be generated on the next weekly cycle.",
  },
  {
    id: "mail-03",
    from: "sophia.kowalski@familyportal.org",
    fromName: "Sophia Kowalski (Arthur's Daughter & POA)",
    subject: "Weekend visit schedule confirmation & PT appointment update",
    date: "Yesterday 02:40 PM",
    unread: false,
    client: "Arthur Kowalski",
    body: "Hi Rachel, just confirming that Arthur's physical therapist will be visiting Friday at 11 AM. PCW Dana is aware and will be present to assist with mobility transfers. Thank you for coordinating so smoothly!",
  },
];

export default {
  id: "email",
  tabId: "email",
  label: "HIPAA Email",
  shortLabel: "Encrypted Clinical Webmail · Payers & ADRC",
  icon: "mail",
  badge: "TLS 1.3",
  category: "Communications",
  render(container, ctx = {}) {
    const s = getOSState();
    if (!s.emailState) {
      s.emailState = {
        messages: [...DEFAULT_EMAILS],
        selectedId: "mail-01",
      };
    }

    const activeMail = s.emailState.messages.find((m) => m.id === s.emailState.selectedId) || s.emailState.messages[0];
    const clientEntries = Object.values(s.ehrCrmRecords || {});

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <!-- Top Status Card -->
        <nord-card padding="m">
          <div class="row between" style="flex-wrap:wrap;gap:10px">
            <div>
              <span class="badge-ai">${icon("mail")} HIPAA Enterprise Email Enclave</span>
              <h2 style="margin:4px 0 2px;font-size:1.2rem">
                agency@lakeshorehealth.com · End-to-End Encrypted (S/MIME + TLS 1.3)
              </h2>
              <p class="muted" style="margin:0;font-size:.78rem">
                Direct integration with county Aging &amp; Disability Resource Centers (ADRC), Managed Care Organizations (MCOs), and ForwardHealth EDI dispatch.
              </p>
            </div>
            <div class="row" style="gap:8px">
              <nord-badge variant="success">FIPS 140-3 Encryption</nord-badge>
              <nord-badge variant="highlight">45 CFR §164.312 Compliant</nord-badge>
            </div>
          </div>
        </nord-card>

        <div class="grid cols-2" style="display:grid;grid-template-columns:380px minmax(0,1fr);gap:14px">
          <!-- Left: Inbox List -->
          <nord-card padding="m">
            <div class="row between" style="margin-bottom:10px">
              <span class="badge-ai">${icon("doc")} Inbox (${s.emailState.messages.filter((m) => m.unread).length} Unread)</span>
              <nord-badge variant="neutral">${s.emailState.messages.length} Messages</nord-badge>
            </div>

            <div style="display:flex;flex-direction:column;gap:8px;max-height:480px;overflow-y:auto">
              ${s.emailState.messages.map((m) => `
                <div class="nr-mail-item" data-mail-id="${m.id}" style="padding:10px;border:1px solid ${m.id === activeMail.id ? "var(--n-color-accent,#6366f1)" : "var(--n-color-border,#d5d9de)"};border-radius:7px;background:${m.id === activeMail.id ? "var(--rachel-ai-bg,#eef2ff)" : "var(--n-color-surface,#fff)"};cursor:pointer">
                  <div class="row between">
                    <strong style="font-size:.77rem">${m.fromName}</strong>
                    ${m.unread ? `<nord-badge variant="highlight">New</nord-badge>` : ""}
                  </div>
                  <div style="font-size:.74rem;font-weight:600;margin:3px 0;line-height:1.2">${m.subject}</div>
                  <div class="muted row between" style="font-size:.69rem">
                    <span>${m.client}</span>
                    <span class="tnum">${m.date}</span>
                  </div>
                </div>
              `).join("")}
            </div>
          </nord-card>

          <!-- Right: Reading Pane & Quick Reply / Compose -->
          <div style="display:flex;flex-direction:column;gap:12px">
            <!-- Active Message Details -->
            <nord-card padding="m">
              <div class="row between" style="margin-bottom:8px">
                <span class="badge-ai">${icon("mail")} Message Viewer</span>
                <nord-badge variant="success">TLS 1.3 Verified</nord-badge>
              </div>

              <h3 style="margin:4px 0 6px;font-size:1.05rem">${activeMail.subject}</h3>
              <div style="padding:8px 12px;background:var(--n-color-background,#f4f5f7);border-radius:6px;font-size:.75rem;margin-bottom:12px">
                <div><strong>From:</strong> ${activeMail.fromName} &lt;${activeMail.from}&gt;</div>
                <div><strong>Date:</strong> ${activeMail.date}</div>
                <div><strong>Associated Client:</strong> ${activeMail.client}</div>
              </div>

              <div style="font-size:.82rem;line-height:1.55;color:var(--n-color-text,#11181c);white-space:pre-line;padding:4px 2px">
                ${activeMail.body}
              </div>
            </nord-card>

            <!-- Quick Secure Reply & Compose Form -->
            <nord-card padding="m">
              <div class="row between" style="margin-bottom:8px">
                <span class="badge-ai">${icon("send")} Compose Encrypted Email</span>
                <nord-badge variant="neutral">Auto-Bcc EHR Vault</nord-badge>
              </div>

              <form id="nr-send-mail-form" style="display:flex;flex-direction:column;gap:8px">
                <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">
                  <div>
                    <label style="font-size:.72rem;font-weight:600;display:block;margin-bottom:3px">Send To:</label>
                    <input id="mail-to" class="nr-input" value="${activeMail.from}" style="font-size:.76rem;width:100%" required />
                  </div>
                  <div>
                    <label style="font-size:.72rem;font-weight:600;display:block;margin-bottom:3px">Subject:</label>
                    <input id="mail-subject" class="nr-input" value="Re: ${activeMail.subject.replace(/^Re: /, "")}" style="font-size:.76rem;width:100%" required />
                  </div>
                </div>

                <div>
                  <label style="font-size:.72rem;font-weight:600;display:block;margin-bottom:3px">Message Body:</label>
                  <textarea id="mail-body" class="nr-input" rows="3" style="font-size:.76rem;width:100%">Acknowledged. The requested documentation has been reviewed and synced to the client's electronic health record.</textarea>
                </div>

                <div class="row between" style="margin-top:4px">
                  <span class="muted" style="font-size:.72rem">✓ Digitally signed with Lakeshore Health Services Ed25519 clinical key</span>
                  <nord-button type="submit" variant="primary" size="s">${icon("send")}&nbsp;Send Secure Email</nord-button>
                </div>
              </form>
            </nord-card>
          </div>
        </div>
      </div>
    `;

    // Select email handler
    container.querySelectorAll("[data-mail-id]").forEach((el) => {
      el.onclick = () => {
        const id = el.getAttribute("data-mail-id");
        s.emailState.selectedId = id;
        const msg = s.emailState.messages.find((m) => m.id === id);
        if (msg) msg.unread = false;
        updateOSState((draft) => {
          draft.emailState = s.emailState;
        });
        this.render(container, ctx);
      };
    });

    // Send email form
    const form = container.querySelector("#nr-send-mail-form");
    if (form) {
      form.onsubmit = (e) => {
        e.preventDefault();
        const to = container.querySelector("#mail-to").value;
        const subject = container.querySelector("#mail-subject").value;
        const body = container.querySelector("#mail-body").value;
        const newMsg = {
          id: `mail-${Date.now()}`,
          from: "agency@lakeshorehealth.com",
          fromName: "Lakeshore Health Services",
          subject,
          date: "Just now",
          unread: false,
          client: activeMail.client,
          body,
        };
        s.emailState.messages.unshift(newMsg);
        s.emailState.selectedId = newMsg.id;
        updateOSState((draft) => {
          draft.emailState = s.emailState;
        });
        this.render(container, ctx);
      };
    }
  },
};
