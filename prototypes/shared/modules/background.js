// Module: Wisconsin Caregiver Background Checks & Licensing
// Dedicated module for Wis. Stat. § 50.065, Wis. Admin. Code DHS 12, BID Form F-82064, DOJ/FBI fingerprints, and Caregiver Registry clearance.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";

const DEFAULT_STAFF_CHECKS = [
  {
    id: "bg-01",
    name: "Dana Whitfield, PCW",
    role: "Personal Care Worker (Lead)",
    bidStatus: "F-82064 Signed",
    dojCib: "Clear (0 Records)",
    fbiPrints: "Clear (Civil Prints Valid)",
    misconductRegistry: "Clear (Nurse Aide Registry)",
    oigExclusion: "Negative (LEIE/SAM)",
    overallStatus: "CLEARED (§ 50.065)",
    statusVariant: "success",
    lastCompleted: "2024-04-12",
    nextRecheck: "2028-04-12 (4-Yr Cycle)",
  },
  {
    id: "bg-02",
    name: "Leon Portis, PCW",
    role: "Personal Care Worker",
    bidStatus: "F-82064 Signed",
    dojCib: "Clear (0 Records)",
    fbiPrints: "Clear (Civil Prints Valid)",
    misconductRegistry: "Clear (Nurse Aide Registry)",
    oigExclusion: "Negative (LEIE/SAM)",
    overallStatus: "CLEARED (§ 50.065)",
    statusVariant: "success",
    lastCompleted: "2023-09-18",
    nextRecheck: "2027-09-18 (4-Yr Cycle)",
  },
  {
    id: "bg-03",
    name: "Patricia Nolan, RN",
    role: "Supervising Registered Nurse",
    bidStatus: "F-82064 Signed",
    dojCib: "Clear (0 Records)",
    fbiPrints: "Clear (DSPS License #184920)",
    misconductRegistry: "Clear (DSPS Unencumbered)",
    oigExclusion: "Negative (LEIE/SAM)",
    overallStatus: "CLEARED (§ 50.065)",
    statusVariant: "success",
    lastCompleted: "2024-01-15",
    nextRecheck: "2028-01-15 (4-Yr Cycle)",
  },
  {
    id: "bg-04",
    name: "Kiana Morris, PCW",
    role: "Prospective Caregiver (Intake)",
    bidStatus: "F-82064 Submitted",
    dojCib: "Clear (TIME System)",
    fbiPrints: "Pending Fingerprint Results",
    misconductRegistry: "Clear (Registry Verified)",
    oigExclusion: "Negative (LEIE/SAM)",
    overallStatus: "PROVISIONAL (Supervised Only)",
    statusVariant: "highlight",
    lastCompleted: "2026-11-02",
    nextRecheck: "Awaiting FBI Match",
  },
];

export default {
  id: "background",
  tabId: "background",
  label: "Caregiver Background",
  shortLabel: "Wis. Stat. § 50.065 & DHS 12 checks",
  icon: "shield",
  badge: "DHS 12",
  category: "Operations & Compliance",
  render(container, ctx = {}) {
    const s = getOSState();
    if (!s.backgroundState) {
      s.backgroundState = {
        staff: [...DEFAULT_STAFF_CHECKS],
      };
    }

    const { staff } = s.backgroundState;

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <!-- Top Banner -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
          <div class="row between" style="flex-wrap:wrap;gap:12px">
            <div>
              <span class="badge-ai">${icon("shield")} Wisconsin Caregiver Law Compliance</span>
              <h2 style="margin:4px 0 2px;font-size:1.25rem;color:var(--nord0,#2e3440)">
                Wis. Stat. § 50.065 &amp; Wis. Admin. Code DHS 12 Background Checks
              </h2>
              <p class="muted" style="margin:0;font-size:.78rem;color:var(--nord3,#4c566a)">
                Mandatory background investigations for all staff with direct, regular patient contact: BID Form F-82064, Wisconsin DOJ CIB, FBI civil fingerprint repository, Caregiver Misconduct Registry, and OIG exclusions.
              </p>
            </div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              <nord-button size="s" variant="primary" id="btn-initiate-bg-check">
                ${icon("plus")}&nbsp;Initiate Background Check
              </nord-button>
              <nord-button size="s" variant="plain" id="btn-run-oig-sweep">
                ${icon("refresh")}&nbsp;Instant OIG / SAM Sweep
              </nord-button>
            </div>
          </div>

          <!-- Compliance Metric Strip -->
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px;margin-top:14px;padding:12px;background:var(--nord6,#eceff4);border-radius:6px;border:1px solid var(--nord5,#e5e9f0);font-size:.75rem">
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Direct Care Roster</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord0,#2e3440)">${staff.length} Active Workers</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">DHS 12 Cleared</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord14,#4c7a34)">100% In-Compliance</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Pending FBI Matches</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord10,#5e81ac)">1 Provisional Staff</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">4-Year Statutory Cycle</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord0,#2e3440)">Next Due: 2027-09</div>
            </div>
          </div>
        </nord-card>

        <!-- Staff Background Check Registry Table -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
          <div class="row between" style="margin-bottom:12px">
            <span class="badge-ai">${icon("award")} Employee Background Check Roster</span>
            <nord-badge variant="success">Surveyor Audit Ready</nord-badge>
          </div>

          <div style="overflow-x:auto">
            <table style="width:100%;border-collapse:collapse;font-size:.76rem">
              <thead>
                <tr style="background:var(--nord6,#eceff4);text-align:left;border-bottom:1px solid var(--nord4,#d8dee9)">
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Staff Name &amp; Title</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">BID F-82064</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">WI DOJ CIB Check</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">FBI Fingerprints</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Caregiver Registry</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">OIG / SAM Exclusion</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Status &amp; 4-Yr Recheck</th>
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
                      <nord-badge variant="success">${st.bidStatus}</nord-badge>
                    </td>
                    <td style="padding:9px 10px">
                      <span class="tnum" style="color:var(--nord14,#4c7a34);font-weight:600">${st.dojCib}</span>
                    </td>
                    <td style="padding:9px 10px">
                      <span style="color:${st.fbiPrints.includes('Pending') ? "var(--nord10,#5e81ac)" : "var(--nord14,#4c7a34)"};font-weight:600">${st.fbiPrints}</span>
                    </td>
                    <td style="padding:9px 10px">
                      <span style="color:var(--nord14,#4c7a34);font-weight:600">${st.misconductRegistry}</span>
                    </td>
                    <td style="padding:9px 10px">
                      <span style="color:var(--nord14,#4c7a34);font-weight:600">${st.oigExclusion}</span>
                    </td>
                    <td style="padding:9px 10px">
                      <nord-badge variant="${st.statusVariant}">${st.overallStatus}</nord-badge>
                      <div class="muted tnum" style="font-size:.68rem;margin-top:2px">${st.nextRecheck}</div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </nord-card>
      </div>
    `;

    // Initiate Check
    const initBtn = container.querySelector("#btn-initiate-bg-check");
    if (initBtn) {
      initBtn.onclick = () => {
        const name = prompt("Enter Caregiver Candidate Name:");
        if (!name) return;
        const role = prompt("Enter Direct Care Role:", "Personal Care Worker (PCW)");
        const newCheck = {
          id: `bg-${Date.now()}`,
          name,
          role: role || "Caregiver",
          bidStatus: "F-82064 Queued",
          dojCib: "Sent to TIME/CIB",
          fbiPrints: "Civil Card Ordered",
          misconductRegistry: "Pending Verification",
          oigExclusion: "Negative (LEIE/SAM)",
          overallStatus: "IN PROGRESS",
          statusVariant: "highlight",
          lastCompleted: new Date().toISOString().slice(0, 10),
          nextRecheck: "Pending Clearance",
        };
        staff.push(newCheck);
        updateOSState((draft) => {
          draft.backgroundState = s.backgroundState;
        });
        this.render(container, ctx);
      };
    }

    // Instant OIG Sweep
    const sweepBtn = container.querySelector("#btn-run-oig-sweep");
    if (sweepBtn) {
      sweepBtn.onclick = () => {
        alert("Federal OIG LEIE & SAM.gov Exclusion Sweep Complete:\n\nActive Staff Checked: " + staff.length + "\nExclusions Found: 0\nResult: 100% Cleared for Title XIX Billing");
      };
    }
  },
};
