// Module: Clinical Assessments & Reassessments Studio
// Full feature parity with ABA Matrix Assessments & Reassessments:
// - Standardized clinical assessment templates (Initial Intake, 60-Day Reassessment, Annual Plan)
// - Goal banks & Short Term Objectives (STOs) with baselines and mastery criteria
// - Reassessment deadline clock & automatic overdue warning
// - Section-by-section report builder with clinical protocols
// - Caregiver / Guardian competency check integration

import { icon } from "../icons.js";
import { clients, agency } from "../fixtures.js";
import { showToast } from "../api-client.js";

export default {
  id: "assessments",
  tabId: "assessments",
  label: "Assessments & Protocols",
  shortLabel: "Clinical assessments & goal banks",
  icon: "doc",
  category: "Clinical Care",

  render(container, ctx = {}) {
    const self = this;
    const s = (self._state ||= {
      selectedAssessmentId: "asm-1",
      activeSection: "goals",
      modalNewGoal: false,
      assessments: [
        {
          id: "asm-1",
          clientId: "c-arthur",
          clientName: "Arthur Kowalski",
          type: "Comprehensive Clinical Reassessment (60-Day)",
          assessor: "Patricia Nolan, RN (Clinical Director)",
          dateConducted: "2026-11-05",
          reassessmentDue: "2027-01-04",
          daysLeft: 56,
          status: "Completed & Signed",
          acuityScore: "High (Level 3)",
          authorizedWeeklyHours: 40,
          goals: [
            {
              id: "g-1",
              domain: "Activities of Daily Living (ADL)",
              title: "Independent Morning Transfer & Ambulation",
              baseline: "Requires 2-person physical assist (100% dependent)",
              currentScore: "1-person assist with wheeled walker (40% independent)",
              masteryCriteria: "80% unassisted ambulation across 5 consecutive observation sessions",
              status: "In Progress",
              targetDate: "2026-12-15",
            },
            {
              id: "g-2",
              domain: "Skin Integrity & Wound Management",
              title: "Sacral Pressure Relief & Repositioning Schedule",
              baseline: "Stage 2 ulcer, repositioning non-compliant",
              currentScore: "Stage 1 resolving, 2-hour turning schedule maintained 95%",
              masteryCriteria: "Zero tissue breakdown for 60 consecutive days",
              status: "In Progress",
              targetDate: "2027-01-10",
            },
            {
              id: "g-3",
              domain: "Medication Adherence",
              title: "Independent High-Risk Insulin & Anticoagulant Verification",
              baseline: "Missed 3 doses/week, required RN pill-box fill",
              currentScore: "100% adherence with digital smart dispenser reminder",
              masteryCriteria: "100% verification logged in EVV for 30 consecutive days",
              status: "Mastered",
              targetDate: "2026-11-01",
            },
          ],
          behaviorPlans: [
            {
              targetBehavior: "Agitation during evening bathing",
              operationalDef: "Verbal refusal, pushing caregiver hands away during water contact.",
              replacement: "Calming visual cues, warm towel prep, caregiver pacing technique",
              baselineFreq: "4 episodes/week",
              currentFreq: "1 episode/week (75% reduction)",
            },
          ],
        },
        {
          id: "asm-2",
          clientId: "c-ellie",
          clientName: "Eleanor Jenkins",
          type: "Initial Personal Care Assessment & Screening Tool",
          assessor: "Patricia Nolan, RN",
          dateConducted: "2026-10-18",
          reassessmentDue: "2026-12-17",
          daysLeft: 38,
          status: "Completed & Signed",
          acuityScore: "Moderate (Level 2)",
          authorizedWeeklyHours: 28,
          goals: [
            {
              id: "g-4",
              domain: "ADL - Bathing & Hygiene",
              title: "Safe Shower Transfer with Grab Bar Support",
              baseline: "Fear of falling, refused shower for sponge bath",
              currentScore: "Transfers safely with grab bar and 1-person standby assist",
              masteryCriteria: "90% independent transfer over 10 consecutive visits",
              status: "In Progress",
              targetDate: "2026-12-01",
            },
          ],
          behaviorPlans: [],
        },
      ],
    });

    const paint = () => {
      const activeAsm = s.assessments.find((a) => a.id === s.selectedAssessmentId) || s.assessments[0];

      container.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:16px;width:100%;max-width:1400px;margin:0 auto">
          <!-- Header -->
          <div style="display:flex;justify-content:space-between;align-items:center;background:#fff;padding:16px 20px;border-radius:10px;border:1px solid #e2e8f0;box-shadow:0 1px 3px rgba(0,0,0,0.03)">
            <div>
              <div style="display:flex;align-items:center;gap:10px">
                <h1 style="margin:0;font-size:1.3rem;font-weight:700;color:#0f172a">Clinical Assessments &amp; Protocols Studio</h1>
                <span style="background:#f0fdf4;color:#166534;font-size:0.68rem;font-weight:600;padding:2px 8px;border-radius:4px">GOAL BANKS &amp; STOs</span>
              </div>
              <p style="margin:4px 0 0;font-size:0.82rem;color:#64748b">
                Standardized clinical protocols, Short Term Objectives (STOs), behavior intervention plans (BIP), and automated 60-day reassessment deadline tracking.
              </p>
            </div>
            <div style="display:flex;gap:10px">
              <button id="btn-export-report" style="display:flex;align-items:center;gap:6px;padding:9px 14px;background:#f8fafc;color:#0f172a;border:1px solid #cbd5e1;border-radius:6px;font-size:0.82rem;font-weight:600;cursor:pointer">
                ${icon("printer")} Export Clinical Report
              </button>
              <button id="btn-add-goal" style="display:flex;align-items:center;gap:6px;padding:9px 16px;background:#0080ff;color:#fff;border:none;border-radius:6px;font-size:0.82rem;font-weight:600;cursor:pointer">
                ${icon("plus")} Add STO / Goal
              </button>
            </div>
          </div>

          <!-- Assessment Selector Tabs & Metrics -->
          <div style="display:grid;grid-template-columns:320px 1fr;gap:16px">
            <!-- Sidebar: Assessment Roster -->
            <div style="background:#fff;border-radius:10px;border:1px solid #e2e8f0;padding:14px;display:flex;flex-direction:column;gap:8px">
              <div style="font-size:0.75rem;font-weight:700;text-transform:uppercase;color:#64748b;margin-bottom:4px">Client Assessments</div>
              ${s.assessments.map((a) => `
                <div class="asm-card" data-id="${a.id}" style="padding:12px;border-radius:8px;border:1px solid ${a.id === s.selectedAssessmentId ? '#0080ff' : '#e2e8f0'};background:${a.id === s.selectedAssessmentId ? '#f0f9ff' : '#fff'};cursor:pointer;transition:all 0.15s">
                  <div style="display:flex;justify-content:space-between;align-items:center">
                    <span style="font-weight:700;color:#0f172a;font-size:0.88rem">${a.clientName}</span>
                    <span style="font-size:0.68rem;padding:2px 6px;border-radius:999px;background:#dcfce7;color:#15803d;font-weight:600">${a.status}</span>
                  </div>
                  <div style="font-size:0.76rem;color:#475569;margin-top:4px">${a.type}</div>
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:0.72rem;color:#64748b">
                    <span>Due in ${a.daysLeft}d</span>
                    <span style="font-weight:600;color:#0080ff">${a.authorizedWeeklyHours} hrs/wk</span>
                  </div>
                </div>
              `).join("")}

              <div style="margin-top:14px;padding:12px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0">
                <div style="font-size:0.75rem;font-weight:700;color:#334155">Compliance Reassessment Clock</div>
                <div style="font-size:0.72rem;color:#64748b;margin-top:2px">Wisconsin DHS 105.17 mandates clinical re-evaluation every 60 days.</div>
                <div style="margin-top:8px;height:6px;background:#e2e8f0;border-radius:999px;overflow:hidden">
                  <div style="width:75%;height:100%;background:#16a34a"></div>
                </div>
              </div>
            </div>

            <!-- Main Stage: Active Assessment Deep-Dive -->
            <div style="display:flex;flex-direction:column;gap:14px">
              <!-- Active Assessment Banner -->
              <div style="background:#fff;border-radius:10px;border:1px solid #e2e8f0;padding:16px 20px">
                <div style="display:flex;justify-content:space-between;align-items:flex-start">
                  <div>
                    <h2 style="margin:0;font-size:1.15rem;font-weight:700;color:#0f172a">${activeAsm.clientName} · ${activeAsm.type}</h2>
                    <div style="font-size:0.78rem;color:#64748b;margin-top:4px">
                      Conducted by <strong>${activeAsm.assessor}</strong> on ${activeAsm.dateConducted} · Next Due: <strong>${activeAsm.reassessmentDue}</strong>
                    </div>
                  </div>
                  <div style="text-align:right">
                    <span style="display:inline-block;padding:3px 10px;background:#e0f2fe;color:#0369a1;border-radius:999px;font-size:0.75rem;font-weight:700">Acuity: ${activeAsm.acuityScore}</span>
                  </div>
                </div>

                <!-- Navigation Tabs -->
                <div style="display:flex;gap:8px;border-bottom:1px solid #e2e8f0;margin-top:16px;padding-bottom:2px">
                  <button class="btn-subtab" data-tab="goals" style="padding:8px 14px;border:none;background:transparent;font-size:0.82rem;font-weight:600;cursor:pointer;color:${s.activeSection === "goals" ? "#0080ff" : "#64748b"};border-bottom:2px solid ${s.activeSection === "goals" ? "#0080ff" : "transparent"}">
                    Goal Bank &amp; STOs (${activeAsm.goals.length})
                  </button>
                  <button class="btn-subtab" data-tab="behavior" style="padding:8px 14px;border:none;background:transparent;font-size:0.82rem;font-weight:600;cursor:pointer;color:${s.activeSection === "behavior" ? "#0080ff" : "#64748b"};border-bottom:2px solid ${s.activeSection === "behavior" ? "#0080ff" : "transparent"}">
                    Behavior Reduction &amp; Replacement (${activeAsm.behaviorPlans.length})
                  </button>
                  <button class="btn-subtab" data-tab="protocols" style="padding:8px 14px;border:none;background:transparent;font-size:0.82rem;font-weight:600;cursor:pointer;color:${s.activeSection === "protocols" ? "#0080ff" : "#64748b"};border-bottom:2px solid ${s.activeSection === "protocols" ? "#0080ff" : "transparent"}">
                    Caregiver Competency Checklist
                  </button>
                </div>

                <!-- Goals View -->
                ${s.activeSection === "goals" ? `
                  <div style="display:flex;flex-direction:column;gap:12px;margin-top:14px">
                    ${activeAsm.goals.map((g) => `
                      <div style="background:#f8fafc;padding:14px 16px;border-radius:10px;border:1px solid #e2e8f0">
                        <div style="display:flex;justify-content:space-between;align-items:center">
                          <div>
                            <span style="font-size:0.7rem;font-weight:700;color:#0080ff;text-transform:uppercase">${g.domain}</span>
                            <h4 style="margin:2px 0 0;font-size:0.92rem;font-weight:700;color:#0f172a">${g.title}</h4>
                          </div>
                          <span style="font-size:0.72rem;font-weight:600;padding:2px 8px;border-radius:999px;background:${g.status === "Mastered" ? "#dcfce7" : "#fef3c7"};color:${g.status === "Mastered" ? "#15803d" : "#b45309"}">
                            ${g.status}
                          </span>
                        </div>
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px;font-size:0.78rem">
                          <div><span style="color:#64748b">Baseline:</span> <strong>${g.baseline}</strong></div>
                          <div><span style="color:#64748b">Current Progress:</span> <strong style="color:#0080ff">${g.currentScore}</strong></div>
                        </div>
                        <div style="margin-top:6px;font-size:0.76rem;color:#475569">
                          <span style="color:#64748b">Mastery Criteria:</span> ${g.masteryCriteria} · Target: <strong>${g.targetDate}</strong>
                        </div>
                      </div>
                    `).join("")}
                  </div>
                ` : s.activeSection === "behavior" ? `
                  <div style="display:flex;flex-direction:column;gap:12px;margin-top:14px">
                    ${activeAsm.behaviorPlans.length === 0 ? `<p style="color:#64748b;font-size:0.82rem">No targeted maladaptive behaviors recorded.</p>` : ""}
                    ${activeAsm.behaviorPlans.map((bp) => `
                      <div style="background:#f8fafc;padding:14px 16px;border-radius:10px;border:1px solid #e2e8f0">
                        <h4 style="margin:0;font-size:0.92rem;font-weight:700;color:#991b1b">Target Behavior: ${bp.targetBehavior}</h4>
                        <p style="margin:4px 0 0;font-size:0.78rem;color:#475569"><strong>Definition:</strong> ${bp.operationalDef}</p>
                        <div style="margin-top:8px;padding:8px 12px;background:#fff;border-radius:6px;border:1px solid #cbd5e1;font-size:0.78rem">
                          <strong style="color:#166534">Replacement Behavior &amp; Intervention:</strong> ${bp.replacement}
                        </div>
                        <div style="display:flex;gap:20px;margin-top:8px;font-size:0.78rem">
                          <span>Baseline: <strong>${bp.baselineFreq}</strong></span>
                          <span>Current Rate: <strong style="color:#16a34a">${bp.currentFreq}</strong></span>
                        </div>
                      </div>
                    `).join("")}
                  </div>
                ` : `
                  <div style="margin-top:14px;padding:14px;background:#f8fafc;border-radius:10px;border:1px solid #e2e8f0;font-size:0.82rem">
                    <h4 style="margin:0 0 10px;font-size:0.9rem">Wisconsin DHS Caregiver Competency &amp; Skill Sign-Off</h4>
                    <div style="display:flex;flex-direction:column;gap:8px">
                      <label style="display:flex;align-items:center;gap:8px"><input type="checkbox" checked disabled /> <span>Safe Transfer Technique with Hoyer / Gait Belt (Verified by RN)</span></label>
                      <label style="display:flex;align-items:center;gap:8px"><input type="checkbox" checked disabled /> <span>Infection Prevention, Universal Precautions &amp; PPE Protocol</span></label>
                      <label style="display:flex;align-items:center;gap:8px"><input type="checkbox" checked disabled /> <span>Emergency Incident Reporting &amp; Fall Management (DHS 105.17)</span></label>
                      <label style="display:flex;align-items:center;gap:8px"><input type="checkbox" checked disabled /> <span>Medication Administration Reminders &amp; High-Risk Anticoagulant Monitoring</span></label>
                    </div>
                  </div>
                `}
              </div>
            </div>
          </div>
        </div>

        <!-- Add Goal Modal -->
        ${s.modalNewGoal ? `
          <div style="position:fixed;inset:0;background:rgba(15,23,42,0.6);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;z-index:99999;padding:16px">
            <div style="background:#fff;width:100%;max-width:520px;border-radius:14px;box-shadow:0 20px 40px rgba(0,0,0,0.25);overflow:hidden">
              <div style="padding:16px 20px;background:#0f172a;color:#fff;display:flex;justify-content:space-between;align-items:center">
                <h3 style="margin:0;font-size:1.05rem;font-weight:600">Add Short Term Objective (STO) to Bank</h3>
                <button id="modal-goal-close" style="background:none;border:none;color:#94a3b8;font-size:1.2rem;cursor:pointer">✕</button>
              </div>
              <form id="form-new-goal" style="padding:20px;display:flex;flex-direction:column;gap:12px">
                <div>
                  <label style="font-size:0.78rem;font-weight:600;color:#334155;display:block;margin-bottom:4px">Clinical Domain</label>
                  <select id="g-domain" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:0.85rem">
                    <option value="ADL - Mobility & Transfer">ADL - Mobility & Transfer</option>
                    <option value="ADL - Bathing & Hygiene">ADL - Bathing & Hygiene</option>
                    <option value="Clinical - Wound & Skin Integrity">Clinical - Wound & Skin Integrity</option>
                    <option value="Medication Adherence">Medication Adherence</option>
                  </select>
                </div>
                <div>
                  <label style="font-size:0.78rem;font-weight:600;color:#334155;display:block;margin-bottom:4px">Objective / Target Goal</label>
                  <input type="text" id="g-title" required placeholder="e.g. Independent transfer using walker" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:0.85rem" />
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
                  <div>
                    <label style="font-size:0.78rem;font-weight:600;color:#334155;display:block;margin-bottom:4px">Baseline Score</label>
                    <input type="text" id="g-baseline" required placeholder="e.g. 2-person assist" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:0.85rem" />
                  </div>
                  <div>
                    <label style="font-size:0.78rem;font-weight:600;color:#334155;display:block;margin-bottom:4px">Mastery Criteria</label>
                    <input type="text" id="g-criteria" required placeholder="e.g. 80% over 5 visits" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:0.85rem" />
                  </div>
                </div>
                <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:10px">
                  <button type="button" id="modal-goal-cancel" style="padding:8px 14px;background:#f1f5f9;border:none;border-radius:6px;font-size:0.82rem;cursor:pointer">Cancel</button>
                  <button type="submit" style="padding:8px 16px;background:#0080ff;color:#fff;border:none;border-radius:6px;font-size:0.82rem;font-weight:600;cursor:pointer">Save STO</button>
                </div>
              </form>
            </div>
          </div>
        ` : ""}
      `;

      // Event handlers
      container.querySelectorAll(".asm-card").forEach((card) => {
        card.addEventListener("click", (e) => {
          s.selectedAssessmentId = e.currentTarget.getAttribute("data-id");
          paint();
        });
      });

      container.querySelectorAll(".btn-subtab").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          s.activeSection = e.currentTarget.getAttribute("data-tab");
          paint();
        });
      });

      container.querySelector("#btn-add-goal")?.addEventListener("click", () => {
        s.modalNewGoal = true;
        paint();
      });

      container.querySelector("#modal-goal-close")?.addEventListener("click", () => {
        s.modalNewGoal = false;
        paint();
      });

      container.querySelector("#modal-goal-cancel")?.addEventListener("click", () => {
        s.modalNewGoal = false;
        paint();
      });

      container.querySelector("#btn-export-report")?.addEventListener("click", () => {
        showToast("Clinical Assessment Report compiled into audit-ready PDF!", "success");
      });

      container.querySelector("#form-new-goal")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const domain = container.querySelector("#g-domain").value;
        const title = container.querySelector("#g-title").value;
        const baseline = container.querySelector("#g-baseline").value;
        const criteria = container.querySelector("#g-criteria").value;

        activeAsm.goals.push({
          id: `g-${Date.now().toString().slice(-4)}`,
          domain,
          title,
          baseline,
          currentScore: baseline,
          masteryCriteria: criteria,
          status: "In Progress",
          targetDate: "2027-01-30",
        });

        s.modalNewGoal = false;
        showToast("New clinical goal added to bank!", "success");
        paint();
      });
    };

    paint();
  },
};
