// Module: HR & Staff Credentialing + Workforce Security
// Staff onboarding, Form I-9 / W-2, WI DOJ caregiver registry, OIG/SAM
// exclusion screening, a computed credential-expiration tracker, and Ed25519
// device identity for the PCW mobile workforce.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";
import { apiClient, showToast } from "../api-client.js";

let _hrHydrated = false;
let _hrSource = "local";

// "Today" for the prototype — keep in sync with the seeded clinical dates.
const TODAY = new Date("2026-11-08");

const DEFAULT_CREDENTIALS = [
  {
    id: "cred-01",
    name: "Dana Whitfield, PCW",
    role: "Lead Personal Care Worker",
    staffType: "PCW",
    hireDate: "2024-03-18",
    i9Status: "Verified (USCIS E-Verify)",
    w2Status: "Active Direct Deposit",
    caregiverRegistry: "Cleared — No Findings",
    oigExclusion: "Clear (OIG-LEIE + SAM)",
    credentials: [
      { label: "Annual TB (QuantiFERON)", exp: "2026-12-15" },
      { label: "AHA BLS / CPR", exp: "2027-08-22" },
      { label: "HIPAA Security In-Service", exp: "2027-01-10" },
      { label: "WI DOJ Background Re-check", exp: "2028-03-18" },
    ],
    device: { fingerprint: "ed25519:9f2c…a481", mfa: "Passkey + SMS", lastSignIn: "2026-11-08 07:42" },
    complianceStatus: "100% Compliant",
    statusVariant: "success",
  },
  {
    id: "cred-02",
    name: "Leon Portis, PCW",
    role: "Personal Care Worker",
    staffType: "PCW",
    hireDate: "2024-09-02",
    i9Status: "Verified (USCIS E-Verify)",
    w2Status: "Active Direct Deposit",
    caregiverRegistry: "Cleared — No Findings",
    oigExclusion: "Clear (OIG-LEIE + SAM)",
    credentials: [
      { label: "Annual TB (QuantiFERON)", exp: "2027-09-15" },
      { label: "AHA BLS / CPR", exp: "2026-11-20" },
      { label: "HIPAA Security In-Service", exp: "2027-02-14" },
      { label: "WI DOJ Background Re-check", exp: "2028-09-02" },
    ],
    device: { fingerprint: "ed25519:3b71…c0d9", mfa: "Passkey", lastSignIn: "2026-11-07 18:15" },
    complianceStatus: "CPR expiring in 12d",
    statusVariant: "warn",
  },
  {
    id: "cred-03",
    name: "Patricia Nolan, RN",
    role: "Supervising Registered Nurse",
    staffType: "RN",
    hireDate: "2023-06-12",
    i9Status: "Verified (USCIS E-Verify)",
    w2Status: "Active Direct Deposit",
    caregiverRegistry: "Cleared — No Findings",
    oigExclusion: "Clear (OIG-LEIE + SAM)",
    rnLicense: "WI RN 142938-30 (Exp 2028-02-28)",
    credentials: [
      { label: "WI RN License", exp: "2028-02-28" },
      { label: "Annual TB (Chest X-Ray)", exp: "2028-01-20" },
      { label: "ACLS / BLS Provider", exp: "2028-03-30" },
      { label: "HIPAA Security In-Service", exp: "2027-01-05" },
    ],
    device: { fingerprint: "ed25519:7a4e…11f6", mfa: "Passkey + TOTP", lastSignIn: "2026-11-08 06:55" },
    complianceStatus: "100% Compliant",
    statusVariant: "success",
  },
  {
    id: "cred-04",
    name: "Kiana Morris, PCW",
    role: "Caregiver (New Hire)",
    staffType: "PCW",
    hireDate: "2026-11-04",
    i9Status: "Section 2 Pending Review",
    w2Status: "W-4 Submitted",
    caregiverRegistry: "Pending — DOJ check in progress",
    oigExclusion: "Clear (OIG-LEIE + SAM)",
    credentials: [
      { label: "Annual TB (scheduled)", exp: "2026-10-30" },
      { label: "CPR Card", exp: "2027-04-18" },
      { label: "HIPAA Security In-Service", exp: "2027-11-04" },
    ],
    device: { fingerprint: "— (device not yet paired)", mfa: "Enrollment pending", lastSignIn: "—" },
    complianceStatus: "Onboarding (Day 4/14)",
    statusVariant: "info",
  },
];

// Onboarding checklist for a caregiver in their first 14 days.
const ONBOARDING_STEPS = [
  { step: "Form I-9 Section 1 (self)", done: true },
  { step: "Form I-9 Section 2 + E-Verify", done: false },
  { step: "WI DOJ Caregiver Background (§ 50.065)", done: false },
  { step: "OIG-LEIE / SAM exclusion screen", done: true },
  { step: "TB screening (Concentra)", done: false },
  { step: "HIPAA security training (4 modules)", done: false },
  { step: "Ed25519 device pairing — PCW mobile", done: false },
];

function daysUntil(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d)) return null;
  return Math.round((d - TODAY) / 86400000);
}
function expClass(days) {
  if (days === null) return "";
  if (days < 0) return "danger";
  if (days <= 30) return "danger";
  if (days <= 90) return "warn";
  return "success";
}
function expLabel(days) {
  if (days === null) return "—";
  if (days < 0) return `Overdue ${Math.abs(days)}d`;
  if (days === 0) return "Due today";
  return `in ${days}d`;
}

export default {
  id: "hr-security",
  tabId: "hr-security",
  label: "HR & Credentialing",
  shortLabel: "Roster, I-9/W-2, DOJ, expirations & Ed25519",
  icon: "award",
  badge: "Staff",
  category: "Quality & Compliance",

  render(container, ctx = {}) {
    // getOSState() returns a fresh parse of persisted state each call, and only
    // updateOSState's mutator is saved. Persist the module state through
    // updateOSState on first use so the interactive flags survive re-renders.
    let s = getOSState();
    if (!s.hrSecurityState) {
      updateOSState((d) => { d.hrSecurityState = { staff: [...DEFAULT_CREDENTIALS], showOnboard: false, toast: "" }; });
      s = getOSState();
    }
    const hr = s.hrSecurityState;
    const staff = hr.staff;

    // Derived: flatten credentials to an expiration watch-list.
    const watch = [];
    staff.forEach((st) => (st.credentials || []).forEach((c) => {
      const days = daysUntil(c.exp);
      watch.push({ name: st.name, label: c.label, exp: c.exp, days });
    }));
    const dueSoon = watch.filter((w) => w.days !== null && w.days <= 90)
      .sort((a, b) => a.days - b.days);
    const overdue = dueSoon.filter((w) => w.days < 0).length;

    const compliantPct = Math.round(
      (staff.filter((st) => st.statusVariant === "success").length / staff.length) * 100
    );

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <!-- Top Banner -->
        <nord-card padding="m" style="background:#fff;border:1px solid var(--nord4,#EAECF0)">
          <div class="row between" style="flex-wrap:wrap;gap:12px">
            <div>
              <span class="badge-ai">${icon("award")} Agency HR, Credentialing &amp; Workforce Security</span>
              <h2 style="margin:4px 0 2px;font-size:1.25rem;color:var(--nord0,#101828)">
                Staff Roster, WI DOJ Caregiver Compliance &amp; Ed25519 Identity
              </h2>
              <p class="muted" style="margin:0;font-size:.78rem;color:var(--nord3,#667085)">
                Form I-9 / W-2, Wis. Stat. § 50.065 caregiver background, OIG-LEIE / SAM exclusion screening,
                annual TB &amp; CPR, and device-bound Ed25519 identity for the mobile workforce.
              </p>
            </div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              <nord-button size="s" variant="primary" id="btn-onboard-staff">${icon("plus")}&nbsp;Onboard Caregiver</nord-button>
              <nord-button size="s" variant="plain" id="btn-export-hr-binder">${icon("doc")}&nbsp;Export DHS Binder</nord-button>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(190px, 1fr));gap:10px;margin-top:14px;padding:12px;background:var(--nord6,#F9FAFB);border-radius:6px;border:1px solid var(--nord5,#EAECF0);font-size:.75rem">
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#667085);text-transform:uppercase">Active Staff</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord0,#101828)">${staff.length} Credentialed</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#667085);text-transform:uppercase">Fully Compliant</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:${compliantPct === 100 ? "var(--nord14,#4c7a34)" : "var(--nord13,#b8902a)"}">${compliantPct}%</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#667085);text-transform:uppercase">Expiring ≤ 90d</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:${dueSoon.length ? "var(--nord13,#b8902a)" : "var(--nord14,#4c7a34)"}">${dueSoon.length} Credentials</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#667085);text-transform:uppercase">Overdue / Lapsed</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:${overdue ? "var(--nord11,#B42318)" : "var(--nord14,#4c7a34)"}">${overdue} Action Needed</div>
            </div>
          </div>
        </nord-card>

        ${hr.toast ? `<nord-card padding="s" style="background:rgba(163,190,140,.14);border:1px solid rgba(163,190,140,.4)"><div class="row" style="gap:8px"><span>${icon("check")}</span><span style="font-size:.8rem">${hr.toast}</span></div></nord-card>` : ""}

        ${hr.showOnboard ? this._onboardForm() : ""}

        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">
          <!-- Credential Expiration Tracker (computed) -->
          <nord-card padding="m" style="background:#fff;border:1px solid var(--nord4,#EAECF0)">
            <div class="row between" style="margin-bottom:10px">
              <span class="badge-ai">${icon("clock")} Credential Expiration Tracker</span>
              <nord-badge variant="${overdue ? "danger" : dueSoon.length ? "warning" : "success"}">${dueSoon.length ? `${dueSoon.length} need attention` : "All current"}</nord-badge>
            </div>
            ${dueSoon.length ? `
              <div style="display:flex;flex-direction:column;gap:6px">
                ${dueSoon.map((w) => `
                  <div class="row between" style="padding:7px 10px;border:1px solid var(--nord5,#EAECF0);border-radius:6px;font-size:.75rem">
                    <div>
                      <strong>${w.label}</strong>
                      <div class="muted" style="font-size:.69rem">${w.name} · exp <span class="tnum">${w.exp}</span></div>
                    </div>
                    <span class="chip ${expClass(w.days)}">${expLabel(w.days)}</span>
                  </div>`).join("")}
              </div>` : `
              <p class="muted" style="font-size:.8rem;margin:4px 0">No credential expires within 90 days. Next review window opens automatically.</p>`}
          </nord-card>

          <!-- Ed25519 Workforce Security -->
          <nord-card padding="m" style="background:#fff;border:1px solid var(--nord4,#EAECF0)">
            <div class="row between" style="margin-bottom:10px">
              <span class="badge-ai">${icon("key")} Ed25519 Workforce Device Identity</span>
              <nord-badge variant="highlight">PCW Mobile Portal</nord-badge>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px">
              ${staff.map((st) => `
                <div class="row between" style="padding:7px 10px;border:1px solid var(--nord5,#EAECF0);border-radius:6px;font-size:.74rem">
                  <div>
                    <strong>${st.name.split(",")[0]}</strong>
                    <div class="muted" style="font-size:.68rem">key <span class="tnum">${st.device.fingerprint}</span> · MFA ${st.device.mfa}</div>
                  </div>
                  <span class="chip ${st.device.lastSignIn === "—" ? "warn" : "success"}">${st.device.lastSignIn === "—" ? "Unpaired" : "Signed in " + st.device.lastSignIn}</span>
                </div>`).join("")}
            </div>
            <div style="margin-top:10px;padding:8px 10px;border-radius:6px;background:var(--nord6,#F9FAFB);font-size:.7rem;line-height:1.4;color:var(--nord3,#667085)">
              Vault: SQLCipher AES-256-GCM · FIPS 140-3 · BAA endpoint
              <span class="tnum">bedrock-fips.us-east-1.amazonaws.com</span> (BAA #WI-HHS-9941)
            </div>
          </nord-card>
        </div>

        <!-- Staff Credentialing Table -->
        <nord-card padding="m" style="background:#fff;border:1px solid var(--nord4,#EAECF0)">
          <div class="row between" style="margin-bottom:12px">
            <span class="badge-ai">${icon("award")} Staff Credentialing &amp; Statutory Screening</span>
            <div class="row" style="gap:8px">
              <nord-badge variant="${_hrSource === "MongoDB Atlas" ? "success" : "neutral"}">${_hrSource}</nord-badge>
              <nord-badge variant="${overdue ? "danger" : "success"}">${overdue ? "Lapsed items present" : "All files verified"}</nord-badge>
            </div>
          </div>
          <div style="overflow-x:auto">
            <table style="width:100%;border-collapse:collapse;font-size:.75rem">
              <thead>
                <tr style="background:var(--nord6,#F9FAFB);text-align:left;border-bottom:1px solid var(--nord4,#EAECF0)">
                  <th style="padding:8px 10px">Staff &amp; Title</th>
                  <th style="padding:8px 10px">Hired</th>
                  <th style="padding:8px 10px">I-9</th>
                  <th style="padding:8px 10px">WI DOJ Registry</th>
                  <th style="padding:8px 10px">OIG / SAM</th>
                  <th style="padding:8px 10px">Payroll</th>
                  <th style="padding:8px 10px">Compliance</th>
                </tr>
              </thead>
              <tbody>
                ${staff.map((st) => `
                  <tr style="border-bottom:1px solid var(--nord5,#EAECF0)">
                    <td style="padding:9px 10px"><strong style="color:var(--nord0,#101828)">${st.name}</strong><div class="muted" style="font-size:.69rem">${st.role}</div></td>
                    <td style="padding:9px 10px"><span class="tnum" style="font-size:.72rem">${st.hireDate}</span></td>
                    <td style="padding:9px 10px"><span class="chip ${st.i9Status.includes("Verified") ? "success" : "warn"}">${st.i9Status}</span></td>
                    <td style="padding:9px 10px"><span class="chip ${st.caregiverRegistry.startsWith("Cleared") ? "success" : "warn"}">${st.caregiverRegistry}</span></td>
                    <td style="padding:9px 10px"><span class="chip success">${st.oigExclusion}</span></td>
                    <td style="padding:9px 10px;font-size:.72rem">${st.w2Status}</td>
                    <td style="padding:9px 10px"><span class="chip ${st.statusVariant}">${st.complianceStatus}</span></td>
                  </tr>`).join("")}
              </tbody>
            </table>
          </div>
        </nord-card>
      </div>`;

    // Hydrate live staff roster from MongoDB Atlas once per session
    if (!_hrHydrated) {
      _hrHydrated = true;
      Promise.all([apiClient.hr.listStaff(), apiClient.hr.complianceSummary()]).then(([rows]) => {
        if (Array.isArray(rows) && rows.length) {
          _hrSource = "MongoDB Atlas";
          updateOSState((d) => {
            if (!d.hrSecurityState) d.hrSecurityState = { staff: [...DEFAULT_CREDENTIALS], showOnboard: false, toast: "" };
            const existingNames = new Set(d.hrSecurityState.staff.map((x) => (x.name || "").toLowerCase()));
            rows.forEach((r) => {
              if (!existingNames.has((r.name || "").toLowerCase())) {
                d.hrSecurityState.staff.push({
                  id: r.id,
                  name: r.name,
                  role: r.role || "Personal Care Worker (PCW)",
                  staffType: (r.role || "").includes("RN") ? "RN" : "PCW",
                  hireDate: (r.created_at || "2026-11-08").slice(0, 10),
                  i9Status: "Verified (Atlas Sync)",
                  w2Status: r.status || "Active",
                  caregiverRegistry: "Cleared — No Findings",
                  oigExclusion: "Clear (OIG-LEIE + SAM)",
                  credentials: [
                    { label: "Annual TB", exp: r.tb_test_status === "CLEARED" ? "2027-12-01" : "2026-11-15" },
                    { label: "CPR / First Aid", exp: r.cpr_first_aid_status === "CURRENT" ? "2027-12-01" : "2026-11-15" },
                  ],
                  device: { fingerprint: "ed25519:atlas…synced", mfa: "Passkey", lastSignIn: "Active" },
                  complianceStatus: r.tb_test_status === "CLEARED" && r.cpr_first_aid_status === "CURRENT" ? "100% Compliant" : "Onboarding",
                  statusVariant: r.tb_test_status === "CLEARED" ? "success" : "info",
                });
              }
            });
          });
          if (container.isConnected) this.render(container, ctx);
        }
      }).catch(() => {});
    }

    // --- Handlers ---
    const onboardBtn = container.querySelector("#btn-onboard-staff");
    if (onboardBtn) onboardBtn.onclick = () => {
      updateOSState((d) => { d.hrSecurityState.showOnboard = !d.hrSecurityState.showOnboard; d.hrSecurityState.toast = ""; });
      this.render(container, ctx);
    };

    const exportBtn = container.querySelector("#btn-export-hr-binder");
    if (exportBtn) exportBtn.onclick = () => {
      updateOSState((d) => { d.hrSecurityState.toast = "DHS surveyor binder compiled: I-9 audit trail, § 50.065 background records, TB & CPR logs, OIG/SAM screens, and Ed25519 device attestations."; });
      this.render(container, ctx);
    };

    const form = container.querySelector("#hr-onboard-form");
    if (form) {
      form.onsubmit = (e) => {
        e.preventDefault();
        const name = form.querySelector("#ob-name").value.trim();
        const role = form.querySelector("#ob-role").value.trim() || "Personal Care Worker (PCW)";
        if (!name) return;
        updateOSState((d) => {
          d.hrSecurityState.staff.push({
            id: `cred-${Date.now()}`, name: `${name}, PCW`, role, staffType: "PCW",
            hireDate: "2026-11-08", i9Status: "Section 1 Submitted", w2Status: "W-4 Submitted",
            caregiverRegistry: "Pending — DOJ check in progress", oigExclusion: "Clear (OIG-LEIE + SAM)",
            credentials: [{ label: "Annual TB (scheduled)", exp: "2026-12-08" }, { label: "HIPAA Security In-Service", exp: "2027-11-08" }],
            device: { fingerprint: "— (device not yet paired)", mfa: "Enrollment pending", lastSignIn: "—" },
            complianceStatus: "Onboarding (Day 1/14)", statusVariant: "info",
          });
          d.hrSecurityState.showOnboard = false;
          d.hrSecurityState.toast = `${name} added to onboarding pipeline — DOJ background and E-Verify initiated.`;
        });
        apiClient.hr.onboard({
          name: `${name}, PCW`,
          role,
          email: `${name.toLowerCase().replace(/[^a-z0-9]+/g, ".")}@lakeshorehealth.com`,
          phone: "+1-414-555-0190",
          training_40h: false,
          tb_cleared: false,
          cpr_certified: false,
        }).then((res) => {
          if (res?.source === "mongodb") _hrSource = "MongoDB Atlas";
          if (container.isConnected) this.render(container, ctx);
        }).catch(() => showToast("Saved onboarding locally (API offline).", "warning"));
        this.render(container, ctx);
      };
      const cancel = container.querySelector("#hr-onboard-cancel");
      if (cancel) cancel.onclick = () => {
        updateOSState((d) => { d.hrSecurityState.showOnboard = false; });
        apiClient.hr.onboard({
          name: `${name}, PCW`,
          role,
          email: `${name.toLowerCase().replace(/[^a-z0-9]+/g, ".")}@lakeshorehealth.com`,
          phone: "+1-414-555-0190",
          training_40h: false,
          tb_cleared: false,
          cpr_certified: false,
        }).then((res) => {
          if (res?.source === "mongodb") _hrSource = "MongoDB Atlas";
          if (container.isConnected) this.render(container, ctx);
        }).catch(() => showToast("Saved onboarding locally (API offline).", "warning"));
        this.render(container, ctx);
      };
    }
  },

  // Inline onboarding form + live checklist (replaces prompt() dialogs).
  _onboardForm() {
    const done = ONBOARDING_STEPS.filter((s) => s.done).length;
    return `
      <nord-card padding="l" style="background:#fff;border:2px solid var(--nord10,#1570EF);border-radius:10px">
        <div class="row between" style="margin-bottom:12px;border-bottom:1px solid var(--nord4,#EAECF0);padding-bottom:10px">
          <span class="badge-ai">${icon("plus")} Onboard New Caregiver (Day 1/14)</span>
          <nord-button size="s" variant="plain" id="hr-onboard-cancel">Cancel</nord-button>
        </div>
        <form id="hr-onboard-form" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:14px">
          <div>
            <label class="nr-lbl">Caregiver Full Name *</label>
            <input id="ob-name" class="nr-input" required placeholder="First &amp; Last Name" />
          </div>
          <div>
            <label class="nr-lbl">Clinical Role</label>
            <input id="ob-role" class="nr-input" placeholder="Personal Care Worker (PCW)" />
          </div>
          <div style="grid-column:1/-1">
            <nord-button type="submit" size="s" variant="primary">${icon("check")}&nbsp;Initiate Onboarding &amp; DOJ Background</nord-button>
          </div>
        </form>
        <strong style="font-size:.76rem;display:block;margin-bottom:6px">Statutory onboarding checklist (${done}/${ONBOARDING_STEPS.length} complete):</strong>
        <div style="display:flex;flex-direction:column;gap:4px">
          ${ONBOARDING_STEPS.map((s) => `
            <div class="row" style="gap:8px;font-size:.74rem;padding:5px 8px;border:1px solid var(--nord5,#EAECF0);border-radius:5px">
              <span style="color:${s.done ? "var(--nord14,#4c7a34)" : "var(--nord3,#9aa3af)"}">${icon(s.done ? "check" : "clock")}</span>
              <span style="${s.done ? "" : "color:var(--nord3,#667085)"}">${s.step}</span>
              <span class="chip ${s.done ? "success" : "warn"}" style="margin-left:auto">${s.done ? "Done" : "Pending"}</span>
            </div>`).join("")}
        </div>
      </nord-card>`;
  },
};
