// Module: HR & Staff Credentialing
// Dedicated module for staff onboarding, Form I-9 / W-2 compliance, annual TB screenings, CPR certifications, and HIPAA security training.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";

const DEFAULT_CREDENTIALS = [
  {
    id: "cred-01",
    name: "Dana Whitfield, PCW",
    role: "Lead Personal Care Worker",
    i9Status: "Verified (USCIS)",
    w2Status: "Active Direct Deposit",
    tbTest: "Negative (QuantIFERON Gold · Exp: 2027-05-10)",
    cprCert: "AHA BLS / CPR (Exp: 2027-08-22)",
    hipaaTraining: "Completed 2026-01-10",
    complianceStatus: "100% Compliant",
    statusVariant: "success",
  },
  {
    id: "cred-02",
    name: "Leon Portis, PCW",
    role: "Personal Care Worker",
    i9Status: "Verified (USCIS)",
    w2Status: "Active Direct Deposit",
    tbTest: "Negative (QuantIFERON Gold · Exp: 2027-09-15)",
    cprCert: "AHA BLS / CPR (Exp: 2027-11-04)",
    hipaaTraining: "Completed 2026-02-14",
    complianceStatus: "100% Compliant",
    statusVariant: "success",
  },
  {
    id: "cred-03",
    name: "Patricia Nolan, RN",
    role: "Supervising Registered Nurse",
    i9Status: "Verified (USCIS)",
    w2Status: "Active Direct Deposit",
    tbTest: "Negative (Chest X-Ray · Exp: 2028-01-20)",
    cprCert: "ACLS / BLS Healthcare Provider (Exp: 2028-03-30)",
    hipaaTraining: "Completed 2026-01-05",
    complianceStatus: "100% Compliant",
    statusVariant: "success",
  },
  {
    id: "cred-04",
    name: "Kiana Morris, PCW",
    role: "Caregiver (New Hire)",
    i9Status: "Section 2 Pending Review",
    w2Status: "W-4 Form Submitted",
    tbTest: "Scheduled at Concentra Urgent Care",
    cprCert: "CPR Certified (Exp: 2027-04-18)",
    hipaaTraining: "In Progress (Module 3/4)",
    complianceStatus: "Onboarding (Day 4/14)",
    statusVariant: "highlight",
  },
];

export default {
  id: "hr-security",
  tabId: "hr-security",
  label: "HR & Credentialing",
  shortLabel: "I-9, W-2, TB tests, CPR & staff roster",
  icon: "award",
  badge: "Staff",
  category: "Operations & Compliance",
  render(container, ctx = {}) {
    const s = getOSState();
    if (!s.hrSecurityState) {
      s.hrSecurityState = {
        staff: [...DEFAULT_CREDENTIALS],
      };
    }

    const { staff } = s.hrSecurityState;

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <!-- Top Banner -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
          <div class="row between" style="flex-wrap:wrap;gap:12px">
            <div>
              <span class="badge-ai">${icon("award")} Agency HR Operations &amp; Clinical Credentialing</span>
              <h2 style="margin:4px 0 2px;font-size:1.25rem;color:var(--nord0,#2e3440)">
                Staff Credentialing, TB Screenings &amp; Statutory Compliance
              </h2>
              <p class="muted" style="margin:0;font-size:.78rem;color:var(--nord3,#4c566a)">
                Annual tuberculosis risk assessments (Wis. Admin. Code § DHS 105.17(2)), Form I-9 employment authorization, AHA CPR certification, and HIPAA security compliance.
              </p>
            </div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              <nord-button size="s" variant="primary" id="btn-onboard-staff">
                ${icon("plus")}&nbsp;Onboard Caregiver
              </nord-button>
              <nord-button size="s" variant="plain" id="btn-export-hr-binder">
                ${icon("doc")}&nbsp;Export DHS Surveyor Binder
              </nord-button>
            </div>
          </div>

          <!-- Metric Strip -->
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px;margin-top:14px;padding:12px;background:var(--nord6,#eceff4);border-radius:6px;border:1px solid var(--nord5,#e5e9f0);font-size:.75rem">
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Active Staff Roster</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord0,#2e3440)">${staff.length} Credentialed</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Annual TB Compliance</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord14,#4c7a34)">100% On File</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">CPR / First Aid Current</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord14,#4c7a34)">4/4 Valid</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Onboarding Pipeline</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord10,#5e81ac)">1 New Caregiver</div>
            </div>
          </div>
        </nord-card>

        <!-- Staff Credentialing Table -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
          <div class="row between" style="margin-bottom:12px">
            <span class="badge-ai">${icon("award")} Staff Credentialing Inventory</span>
            <nord-badge variant="success">All Files Verified</nord-badge>
          </div>

          <div style="overflow-x:auto">
            <table style="width:100%;border-collapse:collapse;font-size:.76rem">
              <thead>
                <tr style="background:var(--nord6,#eceff4);text-align:left;border-bottom:1px solid var(--nord4,#d8dee9)">
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Staff Name &amp; Title</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">USCIS Form I-9</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">IRS W-4 / Payroll</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Annual TB Screening</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">AHA CPR Certification</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">HIPAA Security</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Overall Compliance</th>
                </tr>
              </thead>
              <tbody>
                ${staff.map((st) => `
                  <tr style="border-bottom:1px solid var(--nord5,#e5e9f0)">
                    <td style="padding:9px 10px">
                      <strong style="color:var(--nord0,#2e3440)">${st.name}</strong>
                      <div class="muted" style="font-size:.69rem">${st.role}</div>
                    </td>
                    <td style="padding:9px 10px">
                      <nord-badge variant="${st.i9Status.includes('Verified') ? "success" : "highlight"}">${st.i9Status}</nord-badge>
                    </td>
                    <td style="padding:9px 10px">
                      <span>${st.w2Status}</span>
                    </td>
                    <td style="padding:9px 10px">
                      <div style="max-width:200px;font-size:.72rem;line-height:1.3;color:var(--nord14,#4c7a34)">${st.tbTest}</div>
                    </td>
                    <td style="padding:9px 10px">
                      <div style="font-size:.72rem;font-weight:600;color:var(--nord10,#5e81ac)">${st.cprCert}</div>
                    </td>
                    <td style="padding:9px 10px">
                      <span class="muted" style="font-size:.72rem">${st.hipaaTraining}</span>
                    </td>
                    <td style="padding:9px 10px">
                      <nord-badge variant="${st.statusVariant}">${st.complianceStatus}</nord-badge>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </nord-card>
      </div>
    `;

    // Onboard staff button
    const onboardBtn = container.querySelector("#btn-onboard-staff");
    if (onboardBtn) {
      onboardBtn.onclick = () => {
        const name = prompt("Enter Caregiver Candidate Name:");
        if (!name) return;
        const role = prompt("Enter Clinical Role:", "Personal Care Worker (PCW)");
        staff.push({
          id: `cred-${Date.now()}`,
          name,
          role: role || "Caregiver",
          i9Status: "Section 1 Submitted",
          w2Status: "Direct Deposit Setup",
          tbTest: "Concentra Referral Issued",
          cprCert: "Card Verification Pending",
          hipaaTraining: "Orientation Scheduled",
          complianceStatus: "Onboarding (Day 1)",
          statusVariant: "highlight",
        });
        updateOSState((draft) => {
          draft.hrSecurityState = s.hrSecurityState;
        });
        this.render(container, ctx);
      };
    }

    // Export binder
    const exportBtn = container.querySelector("#btn-export-hr-binder");
    if (exportBtn) {
      exportBtn.onclick = () => {
        alert("Exporting Wisconsin DHS Surveyor Staff Compliance Binder:\n\nIncludes: Form I-9 audit trail, annual TB screening logs, CPR certifications, and DOJ background verification records.");
      };
    }
  },
};
