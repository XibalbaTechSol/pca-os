// Module: Electronic Health Record (EHR)
// Dedicated module for longitudinal clinical charts, ICD-10 diagnoses, e-MAR medications, vitals history, and AI Medical Necessity summaries.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";

export default {
  id: "ehr",
  tabId: "ehr",
  label: "Clinical EHR Chart",
  shortLabel: "Longitudinal chart, ICD-10, e-MAR & vitals",
  icon: "vitals",
  badge: "Clinical",
  category: "Clinical & Care",
  render(container, ctx = {}) {
    const s = getOSState();
    const records = s.ehrCrmRecords || {};
    const clientList = Object.values(records);
    if (!clientList.length) {
      container.innerHTML = `<nord-card padding="m"><p class="muted">No EHR patient records found.</p></nord-card>`;
      return;
    }

    if (!s.activeEhrId || !records[s.activeEhrId]) {
      s.activeEhrId = clientList[0].clientId;
    }

    const rec = records[s.activeEhrId] || clientList[0];

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <!-- Top Banner with Client Selector -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
          <div class="row between" style="flex-wrap:wrap;gap:12px">
            <div>
              <span class="badge-ai">${icon("vitals")} Electronic Health Record · Certified Stage 3 EHR</span>
              <h2 style="margin:4px 0 2px;font-size:1.25rem;color:var(--nord0,#2e3440)">
                ${rec.name} · Longitudinal Clinical Patient Chart
              </h2>
              <p class="muted" style="margin:0;font-size:.78rem;color:var(--nord3,#4c566a)">
                DOB: <strong>${rec.dob}</strong> · Medicaid MID: <code class="tnum" style="background:var(--nord6,#eceff4);padding:1px 5px;border-radius:4px">${rec.mid || rec.medicaidId}</code> · Program: <strong>${rec.program}</strong>
              </p>
            </div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              ${clientList.map((c) => `
                <nord-button size="s" variant="${c.clientId === rec.clientId ? "primary" : "default"}" data-select-ehr="${c.clientId}">
                  ${icon("vitals")}&nbsp;${c.name.split(" ")[0]}
                </nord-button>
              `).join("")}
              <nord-button size="s" variant="plain" id="btn-ehr-add-vitals">
                ${icon("plus")}&nbsp;Log Vitals
              </nord-button>
            </div>
          </div>

          <!-- Clinical Header Bar: Allergies, Code Status, Vitals Strip -->
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:10px;margin-top:14px;padding:10px;background:var(--nord6,#eceff4);border-radius:6px;border:1px solid var(--nord5,#e5e9f0);font-size:.75rem">
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Allergies</span>
              <div style="font-weight:700;color:var(--nord11,#bf616a)">Penicillin (Anaphylaxis), Sulfa</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Code Status</span>
              <div style="font-weight:700;color:var(--nord10,#5e81ac)">Full Code · POST Active</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Blood Pressure</span>
              <div class="tnum" style="font-weight:700">${rec.vitals.bp}</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Heart Rate / SpO2</span>
              <div class="tnum" style="font-weight:700">${rec.vitals.hr} · ${rec.vitals.spo2}</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Fall Risk</span>
              <div style="font-weight:700;color:var(--nord11,#bf616a)">HIGH (Morse Scale: 65)</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">F2F Compliance</span>
              <div style="font-weight:700;color:var(--nord14,#a3be8c)">${rec.f2fStatus}</div>
            </div>
          </div>
        </nord-card>

        <!-- Main EHR 2-Column Clinical Grid -->
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">
          <!-- Column 1: Diagnoses & e-MAR -->
          <div style="display:flex;flex-direction:column;gap:14px">
            <!-- ICD-10 Diagnoses -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:10px">
                <span class="badge-ai">${icon("wound")} ICD-10-CM Clinical Diagnoses</span>
                <nord-badge variant="highlight">${rec.diagnoses.length} Active Codes</nord-badge>
              </div>
              <div style="display:flex;flex-direction:column;gap:6px">
                ${rec.diagnoses.map((d, i) => `
                  <div style="padding:8px 10px;border:1px solid var(--nord5,#e5e9f0);border-radius:6px;background:${i === 0 ? "rgba(94, 129, 172, 0.05)" : "#ffffff"};display:flex;justify-content:space-between;align-items:center;font-size:.76rem">
                    <div>
                      <strong class="tnum" style="color:var(--nord10,#5e81ac);font-size:.82rem">${d.code}</strong>
                      <div style="color:var(--nord0,#2e3440);margin-top:2px">${d.desc}</div>
                    </div>
                    <nord-badge variant="${i === 0 ? "highlight" : "neutral"}">${i === 0 ? "Primary Dx" : "Secondary"}</nord-badge>
                  </div>
                `).join("")}
              </div>
            </nord-card>

            <!-- e-MAR Medications & Alerts -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:10px">
                <span class="badge-ai">${icon("pill")} Electronic MAR &amp; Clinical Alerts</span>
                <nord-badge variant="danger">High-Risk Meds Active</nord-badge>
              </div>
              <div style="display:flex;flex-direction:column;gap:8px">
                ${rec.medications.map((m) => `
                  <div style="padding:10px;border-radius:6px;border:1px solid var(--nord4,#d8dee9);background:var(--nord6,#eceff4);font-size:.75rem">
                    <div class="row between" style="margin-bottom:4px">
                      <strong style="color:var(--nord0,#2e3440);font-size:.8rem">${m.name}</strong>
                      <span class="tnum" style="color:var(--nord3,#4c566a);font-weight:600">${m.schedule}</span>
                    </div>
                    <div style="padding:5px 8px;border-radius:4px;background:${/HIGH-RISK/i.test(m.alert) ? "rgba(191, 97, 106, 0.12)" : "rgba(163, 190, 140, 0.15)"};color:${/HIGH-RISK/i.test(m.alert) ? "var(--nord11,#bf616a)" : "var(--nord14,#4c7a34)"};font-weight:600;font-size:.71rem;border:1px solid ${/HIGH-RISK/i.test(m.alert) ? "rgba(191, 97, 106, 0.3)" : "rgba(163, 190, 140, 0.3)"}">
                      ${m.alert}
                    </div>
                  </div>
                `).join("")}
              </div>
            </nord-card>
          </div>

          <!-- Column 2: Clinical Narrative & AI Scribe Synthesis -->
          <div style="display:flex;flex-direction:column;gap:14px">
            <!-- Bedside Notes & AI Medical Necessity -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:10px">
                <span class="badge-ai">${icon("spark")} Nurse Rachel AI Clinical Scribe</span>
                <nord-badge variant="success">Wis. DHS 107.112 Compliant</nord-badge>
              </div>

              <div style="margin-bottom:12px">
                <strong style="font-size:.78rem;display:block;margin-bottom:4px;color:var(--nord1,#3b4252)">RN Supervisory Bedside Assessment Note:</strong>
                <div style="padding:10px;border-radius:6px;background:var(--nord6,#eceff4);font-size:.75rem;line-height:1.5;color:var(--nord0,#2e3440);border:1px solid var(--nord5,#e5e9f0)">
                  ${rec.rawNurseNotes}
                </div>
              </div>

              <div>
                <strong style="font-size:.78rem;display:block;margin-bottom:4px;color:var(--nord10,#5e81ac)">Nurse Rachel Synthesized Medical Necessity Justification:</strong>
                <div style="padding:10px;border-radius:6px;background:rgba(94, 129, 172, 0.08);border:1px solid rgba(94, 129, 172, 0.25);font-size:.75rem;line-height:1.5;color:var(--nord0,#2e3440)">
                  ${rec.aiSummarizedNarrative}
                </div>
              </div>
            </nord-card>

            <!-- Clinical Encounter Timeline -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:10px">
                <span class="badge-ai">${icon("clock")} Clinical Encounters &amp; Regulatory Milestones</span>
                <nord-badge variant="neutral">Audit Ready</nord-badge>
              </div>
              <div style="display:flex;flex-direction:column;gap:8px;font-size:.75rem">
                <div class="row between" style="padding:7px 10px;border-radius:5px;border:1px solid var(--nord5,#e5e9f0);background:#fff">
                  <div>
                    <strong>Physician 30-Day Face-to-Face Visit</strong>
                    <div class="muted">${rec.physician}</div>
                  </div>
                  <nord-badge variant="success">${rec.f2fDate}</nord-badge>
                </div>
                <div class="row between" style="padding:7px 10px;border-radius:5px;border:1px solid var(--nord5,#e5e9f0);background:#fff">
                  <div>
                    <strong>RN 60-Day In-Person Supervisory Evaluation</strong>
                    <div class="muted">${rec.assignedRn || "Patricia Nolan, RN, BSN"}</div>
                  </div>
                  <nord-badge variant="highlight">Current · Due in 28d</nord-badge>
                </div>
                <div class="row between" style="padding:7px 10px;border-radius:5px;border:1px solid var(--nord5,#e5e9f0);background:#fff">
                  <div>
                    <strong>PCW Care Plan Delivery &amp; Delegated Tasks</strong>
                    <div class="muted">${rec.assignedPcw}</div>
                  </div>
                  <nord-badge variant="success">Active Weekly</nord-badge>
                </div>
              </div>
            </nord-card>
          </div>
        </div>
      </div>
    `;

    // Client tab switcher
    container.querySelectorAll("[data-select-ehr]").forEach((btn) => {
      btn.onclick = () => {
        s.activeEhrId = btn.getAttribute("data-select-ehr");
        updateOSState((draft) => {
          draft.activeEhrId = s.activeEhrId;
        });
        this.render(container, ctx);
      };
    });

    // Log vitals prompt
    const vitalsBtn = container.querySelector("#btn-ehr-add-vitals");
    if (vitalsBtn) {
      vitalsBtn.onclick = () => {
        const bp = prompt("Enter Blood Pressure (e.g. 128/76 mmHg):", rec.vitals.bp);
        if (bp) {
          rec.vitals.bp = bp;
          updateOSState((draft) => {
            draft.ehrCrmRecords[rec.clientId].vitals.bp = bp;
          });
          this.render(container, ctx);
        }
      };
    }
  },
};
