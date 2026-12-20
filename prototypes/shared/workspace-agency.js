/* Agency Desktop Cloud OS & Agency Manager Mobile Workspaces (`workspace-agency.js`) */
import { APPS } from "./manifest.js";
import { agency, claims, clientName, money } from "./fixtures.js";
import { icon } from "./icons.js";
import {
  getOSState,
  updateOSState,
  KANBAN_STAGES,
  TURBOTAX_QUESTIONS,
  SANDATA_PAINPOINTS,
  queryDHSRag,
  OFFICIAL_STATE_FORMS_CATALOG,
} from "./os-state.js";
import { openAppSSOModal } from "./navbars.js";
import { renderTabScreenGallery, wireGalleryButtons } from "./workspace-common.js";
import { renderFormsManagerWorkspace } from "./workspace-forms-manager.js";
import { viewFormPdf, viewVaultPdf, openPdfViewer } from "./pdf-viewer.js";

/* ==========================================================================
 * 1. AGENCY DESKTOP CLOUD OS & AGENCY MANAGER MOBILE PARITY WORKSPACES
 * ========================================================================== */
let activeEhrClientId = "c-arthur";
let activePdfTemplateId = "PA/RF F-11018";

export const OFFICIAL_FORWARDHEALTH_FORMS = [
  {
    id: "PA/RF F-11018",
    shortLabel: "PA/RF F-11018",
    name: "ForwardHealth PA/RF (Form F-11018)",
    badge: "119 AcroForm Fields",
    desc: "Mandatory Prior Authorization Request Form (Process Type 121 · Personal Care)",
    file: "/forms/f11018_pa_rf.pdf",
    downloadName: "ForwardHealth_PA_RF_F-11018.pdf",
    size: "2.4 MB",
  },
  {
    id: "WI PCST F-11133",
    shortLabel: "PCST F-11133",
    name: "Wisconsin PCST (Form F-11133)",
    badge: "199 AcroForm Fields",
    desc: "Personal Care Screening Tool (11-Page Comprehensive ADL & Time Allocation)",
    file: "/forms/f11133_pcst.pdf",
    downloadName: "Wisconsin_PCST_F-11133.pdf",
    size: "1.1 MB",
  },
  {
    id: "PC Addendum F-11136",
    shortLabel: "Addendum F-11136",
    name: "Personal Care Addendum (Form F-11136)",
    badge: "168 AcroForm Fields",
    desc: "Clinical Task Justification & Behavioral Addendum to Prior Authorization",
    file: "/forms/f11136_pc_addendum.pdf",
    downloadName: "Wisconsin_PC_Addendum_F-11136.pdf",
    size: "195 KB",
  },
  {
    id: "Provider Ack F-11134",
    shortLabel: "Ack F-11134",
    name: "Provider & Member Ack (Form F-11134)",
    badge: "7 AcroForm Fields",
    desc: "Personal Care Prior Authorization Provider & Member Acknowledgement",
    file: "/forms/f11134_provider_acknowledgement.pdf",
    downloadName: "Wisconsin_PA_Provider_Ack_F-11134.pdf",
    size: "57 KB",
  },
  {
    id: "CMS-485 Plan of Care",
    shortLabel: "CMS-485 POC",
    name: "CMS-485 Home Health Plan of Care",
    badge: "27 AcroForm Fields",
    desc: "Physician Certification, Orders, & 60-Day Recertification",
    file: null,
    downloadName: "CMS_485_Plan_of_Care.pdf",
    size: "Dynamic",
  },
];

export function renderAgencyWorkspace(container, tabId, callbacks = {}) {
  const s = getOSState();
  const surfaceKey = callbacks.appKey || "agency";
  const isMobileParity = surfaceKey === "agency_mobile";
  const user = s.auth[surfaceKey] || s.auth.agency;
  const wrapStyle = isMobileParity
    ? "padding:12px;display:flex;flex-direction:column;gap:10px"
    : "";

  // --------------------------------------------------------------------------
  // TAB 1: REFERRAL -> PRIOR AUTH APPROVAL KANBAN + MODULAR COMMAND HUB
  // --------------------------------------------------------------------------
  if (tabId === "kanban-pa" || tabId === "command-hub") {
    container.innerHTML = `
      <div style="${wrapStyle}">
        <nord-stack gap="m">
          <!-- Configurable Modular & Anywhere Parity Header -->
          <nord-card padding="m">
            <div class="row between" style="flex-wrap:wrap;gap:10px">
              <div>
                <div class="row" style="gap:8px;flex-wrap:wrap">
                  <span class="badge-ai">${icon("grid")} ${isMobileParity ? "Agency Manager Mobile (100% Desktop Parity)" : "Referral → Prior Auth Approval Pipeline"}</span>
                </div>
                <h2 style="margin:4px 0 2px;font-size:${isMobileParity ? "1.05rem" : "1.25rem"}">
                  End-to-End Referral → ForwardHealth 271 → Initial RN → 30d MD F2F &amp; ROI → PA Approval Kanban
                </h2>
                <p class="muted" style="margin:0;font-size:.78rem">
                  Signed in as <strong>${user.name}</strong> (${user.credential}) · Manage your agency from the office desktop or anywhere in the world on mobile with 100% feature parity.
                </p>
              </div>
              <div class="row" style="gap:6px;flex-wrap:wrap">
                <nord-button size="s" id="nr-toggle-new-referral" variant="primary">${icon("plus")}&nbsp;New Client Referral</nord-button>
              </div>
            </div>

            <!-- New Client Referral Intake Form -->
            <form id="nr-new-referral-form" hidden style="margin-top:12px;padding:12px;border:1px solid var(--n-color-border,#d5d9de);border-radius:8px;background:var(--n-color-background,#f4f5f7)">
              <div class="row between" style="margin-bottom:8px">
                <strong style="font-size:.84rem">New Client Referral Intake (Creates Kanban Card + Integrated EHR/CRM Record)</strong>
                <nord-badge variant="highlight">Auto-Triggers X12 270/271 Check</nord-badge>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px">
                <input class="nr-input" id="ref-client-name" placeholder="Client Full Name (e.g., Robert Vance)" required />
                <input class="nr-input" id="ref-mid" placeholder="ForwardHealth MID (10 digits)" value="1009948210" required />
                <input class="nr-input" id="ref-source" placeholder="Referral Source (e.g., Aurora Discharge)" required />
                <input class="nr-input" id="ref-pcp" placeholder="Ordering MD (for 30-Day F2F & ROI)" value="Dr. S. Patel, MD" required />
                <input class="nr-input" id="ref-dx" placeholder="Primary ICD-10 (e.g., G20.A1 Parkinson's)" value="I69.351 Hemiplegia" required />
              </div>
              <div class="row" style="gap:8px;margin-top:8px">
                <nord-button type="submit" size="s" variant="primary">${icon("check")}&nbsp;Create Referral + Verify ForwardHealth 271</nord-button>
                <span class="muted" style="font-size:.73rem">Automatically creates EHR chart, queues 30-day Physician F2F &amp; ROI packet.</span>
              </div>
            </form>
          </nord-card>

          <!-- Executive KPI Strip -->
          <div class="grid ${isMobileParity ? "cols-2" : "cols-4"}">
            <nord-card padding="m">
              <div class="stat">
                <span class="k">Referral → PA Pipeline</span>
                <span class="v tnum">${s.intakeKanban.length} Clients</span>
                <span class="muted" style="font-size:.71rem">${s.intakeKanban.filter((k) => k.stage === "pa_approved").length} Approved · ${s.intakeKanban.filter((k) => k.stage !== "pa_approved").length} Active</span>
              </div>
            </nord-card>
            <nord-card padding="m">
              <div class="stat">
                <span class="k">ForwardHealth 270/271</span>
                <span class="v tnum" style="color:var(--clock-ok)">100% Active</span>
                <span class="muted" style="font-size:.71rem">Title XIX · MAPP · Family Care · IRIS</span>
              </div>
            </nord-card>
            <nord-card padding="m">
              <div class="stat">
                <span class="k">30-Day MD F2F &amp; ROIs</span>
                <span class="v tnum" style="color:var(--rachel-ai)">${s.roiAndESignQueue.filter((r) => r.savedToEhr).length}/${s.roiAndESignQueue.length} Saved</span>
                <span class="muted" style="font-size:.71rem">ACA § 6407 · Auto-Saved to EHR</span>
              </div>
            </nord-card>
            <nord-card padding="m">
              <div class="stat">
                <span class="k">SMS &amp; Push Dispatched</span>
                <span class="v tnum" style="color:var(--clock-ok)">${s.smsAndNotificationsLog.length} Sent</span>
                <span class="muted" style="font-size:.71rem">Client &amp; PCW HIPAA Notifications</span>
              </div>
            </nord-card>
          </div>

          <!-- 6-Stage End-to-End Referral -> Prior Auth Approval Kanban Board -->
          <nord-card padding="m">
            <div class="row between" style="flex-wrap:wrap;gap:8px;margin-bottom:10px">
              <div>
                <span class="badge-ai">${icon("route")} 6-Stage Referral Through Prior Auth Approval Kanban</span>
                <h3 style="margin:3px 0 0;font-size:1rem">
                  1. Referral → 2. ForwardHealth 270/271 → 3. Initial RN Assessment → 4. 30-Day MD F2F &amp; ROI → 5. PA Compilation → 6. PA Approval &amp; SMS
                </h3>
              </div>
              <div class="row" style="gap:6px">
                <nord-button size="s" data-switch-tab="turbotax-pdf">${icon("spark")}&nbsp;Open TurboTax PDF Wizard</nord-button>
                <nord-button size="s" data-switch-tab="roi-sms-esign">${icon("send")}&nbsp;ROI, E-Sign &amp; SMS Hub</nord-button>
              </div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(6,minmax(245px,1fr));gap:10px;overflow-x:auto;padding-bottom:6px">
              ${KANBAN_STAGES.map((stg, stgIdx) => {
                const cards = s.intakeKanban.filter((c) => c.stage === stg.id);
                return `
                  <div style="background:var(--brand-sky-soft,#eaf1fc);border:1px solid var(--n-color-border,#d5d9de);border-radius:var(--radius-card,14px);padding:9px;display:flex;flex-direction:column;gap:8px;min-height:320px">
                    <div style="border-bottom:2px solid var(--rachel-ai);padding-bottom:6px">
                      <div class="row between">
                        <strong style="font-size:.77rem">${stg.title}</strong>
                        <nord-badge variant="${stg.id === "pa_approved" ? "success" : "highlight"}">${cards.length}</nord-badge>
                      </div>
                      <div class="muted" style="font-size:.68rem">${stg.desc}</div>
                    </div>

                    ${cards.map((c) => `
                      <div style="background:var(--n-color-surface,#fff);border:1px solid var(--n-color-border,#d5d9de);border-radius:calc(var(--radius-card, 14px) - 4px);padding:10px;font-size:.74rem;display:flex;flex-direction:column;gap:6px;box-shadow:0 2px 5px rgba(0,0,0,.04)">
                        <div class="row between">
                          <strong style="font-size:.84rem">${c.name}</strong>
                          <span class="muted tnum" style="font-size:.67rem">MID ${c.medicaidId}</span>
                        </div>
                        <div class="muted" style="font-size:.69rem">${c.referralSource}</div>

                        <div class="row" style="gap:5px;flex-wrap:wrap">
                          <span style="font-size:.65rem;padding:2px 7px;border-radius:999px;background:rgba(163,190,140,.16);color:var(--clock-ok)">${c.insurance271Status.includes("Verified") ? "271 Verified" : "271 Pending"}</span>
                          ${c.f2fStatus.includes("URGENT") ? `<span style="font-size:.65rem;padding:2px 7px;border-radius:999px;background:rgba(191,97,106,.14);color:var(--clock-crit)">F2F urgent</span>` : ""}
                        </div>

                        <div style="font-size:.7rem;padding:5px 7px;border-radius:5px;background:var(--rachel-ai-bg);color:var(--rachel-ai)">
                          <strong>Next:</strong> ${stgIdx < KANBAN_STAGES.length - 1 ? "Advance to " + KANBAN_STAGES[stgIdx + 1].title : "Maintain PA & recertify at Day 60"}
                        </div>

                        <details>
                          <summary style="cursor:pointer;color:var(--n-color-text-weaker,#4c566a);font-weight:600;font-size:.69rem">Details &amp; actions</summary>
                          <div style="margin-top:7px;display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;font-size:.69rem">
                            <span><strong>271 Ins:</strong> ${c.insurance271Status}</span>
                            <span><strong>RN PCST:</strong> ${c.initialAssessmentDate}</span>
                            <span style="color:${c.f2fStatus.includes("URGENT") ? "var(--clock-crit)" : "inherit"}"><strong>30d MD F2F:</strong> ${c.f2fStatus}</span>
                            <span><strong>ROI / EHR:</strong> ${c.roiStatus}</span>
                            <span style="grid-column:1/-1"><strong>PA / Units:</strong> <span class="tnum" style="color:var(--rachel-ai)">${c.paNumber} (${c.weeklyHours} hrs/wk · ${c.weeklyUnits} u)</span></span>
                          </div>
                          <div class="row" style="flex-wrap:wrap;gap:4px;margin-top:7px">
                            <nord-button size="s" data-kanban-ehr="${c.clientId || "c-arthur"}">EHR/CRM</nord-button>
                            <nord-button size="s" data-kanban-pdf="${c.clientId || "c-arthur"}">${icon("doc")}&nbsp;Auto-Fill F-11018</nord-button>
                            ${stgIdx >= 3 ? `<nord-button size="s" variant="highlight" data-kanban-esign="${c.clientId || "c-arthur"}">${icon("signature")}&nbsp;E-Sign</nord-button>` : ""}
                            ${stgIdx === KANBAN_STAGES.length - 1 ? `<nord-button size="s" data-kanban-notify="${c.id}">${icon("send")}&nbsp;Re-Send Client/PCW SMS</nord-button>` : ""}
                          </div>
                        </details>

                        ${stgIdx < KANBAN_STAGES.length - 1 ? `
                          <nord-button size="s" variant="primary" data-kanban-advance="${c.id}">
                            ${stgIdx === KANBAN_STAGES.length - 2 ? "Approve PA + SMS →" : "Advance Stage →"}
                          </nord-button>
                        ` : ""}
                      </div>
                    `).join("")}
                  </div>
                `;
              }).join("")}
            </div>
          </nord-card>

          ${renderTabScreenGallery(surfaceKey, "kanban-pa", callbacks.onOpenMock)}
        </nord-stack>
      </div>
    `;

    wireKanbanAndHubHandlers(container, tabId, callbacks, surfaceKey);
    wireGalleryButtons(container, callbacks.onOpenMock);
    return;
  }

  // --------------------------------------------------------------------------
  // TAB 2: TURBOTAX-STYLE AI CARE MAXIMIZER, NOTE SUMMARIZER & PDF AUTO-FILL
  // --------------------------------------------------------------------------
  if (tabId === "turbotax-pdf") {
    const wiz = s.turboTaxWizard;
    const fillMode = wiz.fillMode || "guided";
    const currentStep = wiz.currentWizardStep || 1;
    const selectedClient = s.ehrCrmRecords[wiz.selectedClientId] || s.ehrCrmRecords["c-arthur"];
    const clientEntries = Object.values(s.ehrCrmRecords);

    // Compute live hours & units from selected answers
    let bonusHrs = 0;
    TURBOTAX_QUESTIONS.forEach((q) => {
      const ans = wiz.answers[q.id];
      const opt = q.options[ans] || q.options[0];
      if (opt) bonusHrs += opt.bonusHours;
    });
    const baseline = +(wiz.baselineHours ?? wiz.baseHours ?? 22.0);
    const maxHours = +(baseline + bonusHrs).toFixed(1);
    const maxUnits = Math.round(maxHours * 4);

    const quick = wiz.quickFormFields || {};
    const qBillingProvider = quick.billingProvider || "Heritage Health Services LLC";
    const qProviderNumber = quick.providerNumber || "WI-PCA-44910";
    const qProcessType = quick.processType || "121";
    const qTaxonomy = quick.taxonomy || "251E00000X";
    const qPrescribingMd = quick.prescribingMd || selectedClient.physician;
    const qPrescribingNpi = quick.prescribingNpi || "1487293012";
    const qF2fDate = quick.f2fDate || selectedClient.f2fDate;
    const qPrimaryIcd = quick.primaryIcd || (selectedClient.diagnoses[0]?.code || "G20.A1");
    const qSecondaryIcd = quick.secondaryIcd || (selectedClient.diagnoses[1]?.code || "I10");
    const qStartDate = quick.requestedStartDate || "2026-11-01";
    const qHours = quick.t1019WeeklyHours || maxHours;
    const qUnits = Math.round(qHours * 4);

    container.innerHTML = `
      <div style="${wrapStyle}">
        <nord-stack gap="m">
          <nord-card padding="m">
            <div class="row between" style="flex-wrap:wrap;gap:10px">
              <div>
                <span class="badge-ai">${icon("spark")} Nurse Rachel "TurboTax-Style" Care Maximizer &amp; Dynamic PDF Auto-Filler</span>
                <h2 style="margin:4px 0 2px;font-size:${isMobileParity ? "1.05rem" : "1.22rem"}">
                  Two-Mode PDF Studio · Quick Entry with EHR Autofill or Guided Clinical Questionnaire
                </h2>
                <p class="muted" style="margin:0;font-size:.78rem">
                  Nurse Rachel interviews the clinician like TurboTax, calculates maximum justifiable hours under <strong>Wis. Admin. Code § DHS 107.112</strong>, summarizes raw bedside notes, and dynamically auto-fills <strong>PA/RF F-11018, CMS-485, PCST F-11133, HIPAA ROI, and F-11049</strong> from the client's integrated EHR/CRM.
                </p>
              </div>
              <div class="row" style="gap:6px;flex-wrap:wrap">
                <label style="font-size:.76rem;font-weight:700">Active EHR/CRM Client:</label>
                <select id="nr-tt-client-select" class="nr-input" style="width:auto;font-weight:600">
                  ${clientEntries.map((c) => `
                    <option value="${c.clientId}" ${c.clientId === selectedClient.clientId ? "selected" : ""}>
                      ${c.name} (MID ${c.mid} · ${c.program})
                    </option>
                  `).join("")}
                </select>
              </div>
            </div>
          </nord-card>

          <!-- Mode Switcher: Mode A (Quick Entry) vs Mode B (Guided Questionnaire) -->
          <nord-card padding="s">
            <div class="row between" style="flex-wrap:wrap;gap:8px">
              <div style="font-size:.78rem;font-weight:700;display:flex;align-items:center;gap:6px">
                <span>${icon("doc")}&nbsp;Prior Auth Workflow Mode:</span>
                <span class="muted" style="font-weight:400;font-size:.73rem">Select dense manual workstation or progressive TurboTax-style guided questionnaire:</span>
              </div>
              <div class="row" style="gap:4px">
                <button type="button" class="nr-sso-trigger-pill ${fillMode === "quick" ? "active-pill" : ""}" data-tt-set-mode="quick" style="${fillMode === "quick" ? "background:var(--rachel-ai);color:#fff;font-weight:700" : "background:#fff"}">
                  ⚡ Mode A: Manual Quick Entry &amp; Autofill
                </button>
                <button type="button" class="nr-sso-trigger-pill ${fillMode === "guided" ? "active-pill" : ""}" data-tt-set-mode="guided" style="${fillMode === "guided" ? "background:var(--rachel-ai);color:#fff;font-weight:700" : "background:#fff"}">
                  📋 Mode B: TurboTax Guided Questionnaire
                </button>
              </div>
            </div>
          </nord-card>

          <!-- Live Care Hours & Revenue Maximizer Meter -->
          <nord-card padding="m">
            <div class="row between" style="flex-wrap:wrap;gap:10px;margin-bottom:8px">
              <div>
                <strong style="font-size:.9rem">Live ForwardHealth PCST Care Allocation Maximizer (${selectedClient.name})</strong>
                <div class="muted" style="font-size:.75rem">Every clinical risk factor captured below adds statutorily justified minutes on DHS Form F-11133 &amp; PA/RF F-11018</div>
              </div>
              <div class="row" style="gap:8px;flex-wrap:wrap">
                <nord-badge>Baseline: ${baseline.toFixed(1)} hrs/wk (88 u)</nord-badge>
                <nord-badge variant="highlight">TurboTax AI Bonus: +${bonusHrs.toFixed(1)} hrs/wk</nord-badge>
                <nord-badge variant="success">Maximized Total: ${maxHours} hrs/wk (${maxUnits} Units/wk · T1019)</nord-badge>
              </div>
            </div>
            <div style="height:12px;background:var(--n-color-background,#e5e8eb);border-radius:999px;overflow:hidden;display:flex">
              <div style="width:${Math.min(100, (baseline / 45) * 100)}%;background:#64748b" title="Baseline Hours"></div>
              <div style="width:${Math.min(100, (bonusHrs / 45) * 100)}%;background:var(--rachel-ai)" title="TurboTax AI Justified Add-On Hours"></div>
            </div>
          </nord-card>

          <div class="grid ${isMobileParity ? "cols-1" : "cols-2"}">
            <!-- Left Column: EITHER Mode A (Quick Entry) OR Mode B (TurboTax Guided Questionnaire) -->
            ${fillMode === "quick" ? `
              <!-- MODE A: MANUAL QUICK ENTRY WITH EHR/CRM AUTOFILL -->
              <nord-card padding="m">
                <div class="row between" style="margin-bottom:8px">
                  <span class="badge-ai">${icon("bolt")}&nbsp;Mode A · Manual Quick Entry &amp; Direct AcroForm Editor</span>
                  <nord-button size="s" variant="primary" id="nr-tt-quick-autofill-btn">${icon("spark")}&nbsp;1-Click Autofill from EHR</nord-button>
                </div>
                <p class="muted" style="font-size:.73rem;margin:0 0 10px">
                  High-density direct data entry for billing specialists. Edit fields below to instantly update the State AcroForm preview in real time, or pull live demographics from the client's chart.
                </p>

                <div style="display:flex;flex-direction:column;gap:10px">
                  <!-- Section 1: Billing Provider -->
                  <div style="padding:8px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px;background:var(--n-color-background,#f8fafc)">
                    <strong style="font-size:.72rem;text-transform:uppercase;color:var(--rachel-ai);display:block;margin-bottom:4px">Section I: Billing Provider Information</strong>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
                      <div>
                        <label style="font-size:.68rem;font-weight:600">Provider Name:</label>
                        <input type="text" class="nr-input" id="nr-quick-provider-name" value="${qBillingProvider}" style="font-size:.73rem;padding:3px 6px"/>
                      </div>
                      <div>
                        <label style="font-size:.68rem;font-weight:600">Medicaid Provider #:</label>
                        <input type="text" class="nr-input" id="nr-quick-provider-no" value="${qProviderNumber}" style="font-size:.73rem;padding:3px 6px"/>
                      </div>
                      <div>
                        <label style="font-size:.68rem;font-weight:600">Process Type:</label>
                        <input type="text" class="nr-input" id="nr-quick-process-type" value="${qProcessType}" style="font-size:.73rem;padding:3px 6px"/>
                      </div>
                      <div>
                        <label style="font-size:.68rem;font-weight:600">Taxonomy Code:</label>
                        <input type="text" class="nr-input" id="nr-quick-taxonomy" value="${qTaxonomy}" style="font-size:.73rem;padding:3px 6px"/>
                      </div>
                    </div>
                  </div>

                  <!-- Section 2: Member Demographics -->
                  <div style="padding:8px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px;background:var(--n-color-background,#f8fafc)">
                    <strong style="font-size:.72rem;text-transform:uppercase;color:var(--rachel-ai);display:block;margin-bottom:4px">Section II: ForwardHealth Member Demographics</strong>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
                      <div>
                        <label style="font-size:.68rem;font-weight:600">Member Name:</label>
                        <input type="text" class="nr-input" id="nr-quick-member-name" value="${selectedClient.name}" style="font-size:.73rem;padding:3px 6px"/>
                      </div>
                      <div>
                        <label style="font-size:.68rem;font-weight:600">ForwardHealth MID:</label>
                        <input type="text" class="nr-input" id="nr-quick-member-mid" value="${selectedClient.mid}" style="font-size:.73rem;padding:3px 6px"/>
                      </div>
                    </div>
                  </div>

                  <!-- Section 3: Physician & Diagnoses -->
                  <div style="padding:8px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px;background:var(--n-color-background,#f8fafc)">
                    <strong style="font-size:.72rem;text-transform:uppercase;color:var(--rachel-ai);display:block;margin-bottom:4px">Section III: Prescribing Physician &amp; ICD-10 Codes</strong>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
                      <div>
                        <label style="font-size:.68rem;font-weight:600">Prescribing Physician:</label>
                        <input type="text" class="nr-input" id="nr-quick-prescribing-md" value="${qPrescribingMd}" style="font-size:.73rem;padding:3px 6px"/>
                      </div>
                      <div>
                        <label style="font-size:.68rem;font-weight:600">Physician NPI:</label>
                        <input type="text" class="nr-input" id="nr-quick-prescribing-npi" value="${qPrescribingNpi}" style="font-size:.73rem;padding:3px 6px"/>
                      </div>
                      <div>
                        <label style="font-size:.68rem;font-weight:600">Primary ICD-10:</label>
                        <input type="text" class="nr-input" id="nr-quick-primary-icd" value="${qPrimaryIcd}" style="font-size:.73rem;padding:3px 6px"/>
                      </div>
                      <div>
                        <label style="font-size:.68rem;font-weight:600">Secondary ICD-10:</label>
                        <input type="text" class="nr-input" id="nr-quick-secondary-icd" value="${qSecondaryIcd}" style="font-size:.73rem;padding:3px 6px"/>
                      </div>
                      <div>
                        <label style="font-size:.68rem;font-weight:600">30-Day F2F Date:</label>
                        <input type="date" class="nr-input" id="nr-quick-f2f-date" value="${qF2fDate}" style="font-size:.73rem;padding:3px 6px"/>
                      </div>
                      <div>
                        <label style="font-size:.68rem;font-weight:600">Requested Start Date:</label>
                        <input type="date" class="nr-input" id="nr-quick-start-date" value="${qStartDate}" style="font-size:.73rem;padding:3px 6px"/>
                      </div>
                    </div>
                  </div>

                  <!-- Section 4: Authorized Hours & Box 24 -->
                  <div style="padding:8px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px;background:var(--n-color-background,#f8fafc)">
                    <strong style="font-size:.72rem;text-transform:uppercase;color:var(--rachel-ai);display:block;margin-bottom:4px">Section IV: T1019 Hours &amp; Box 24 Justification</strong>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px">
                      <div>
                        <label style="font-size:.68rem;font-weight:600">Requested Hours/Week:</label>
                        <input type="number" step="0.5" class="nr-input" id="nr-quick-weekly-hours" value="${qHours}" style="font-size:.73rem;padding:3px 6px"/>
                      </div>
                      <div>
                        <label style="font-size:.68rem;font-weight:600">15-Min Units/Week (T1019):</label>
                        <input type="number" class="nr-input" id="nr-quick-weekly-units" value="${qUnits}" readonly style="font-size:.73rem;padding:3px 6px;background:#e2e8f0"/>
                      </div>
                    </div>
                    <label style="font-size:.68rem;font-weight:600;display:block;margin-bottom:2px">Box 24 Medical Necessity Justification Narrative:</label>
                    <textarea id="nr-quick-narrative" class="nr-input" rows="3" style="font-size:.73rem">${selectedClient.aiSummarizedNarrative}</textarea>
                  </div>
                </div>
              </nord-card>
            ` : `
              <!-- MODE B: TURBOTAX-STYLE GUIDED STEP-BY-STEP INTERVIEW -->
              <nord-card padding="m">
                <!-- Stepper Progress Header -->
                <div class="row between" style="margin-bottom:10px;border-bottom:1px solid var(--n-color-border,#cbd5e1);padding-bottom:8px">
                  <div>
                    <span class="badge-ai">${icon("spark")}&nbsp;Mode B · TurboTax Guided Questionnaire</span>
                    <div style="font-size:.72rem;font-weight:700;color:var(--rachel-ai);margin-top:2px">
                      Step ${currentStep} of 5 &bull; ${
                        currentStep === 1 ? "Member Demographics &amp; Provider Credentials" :
                        currentStep === 2 ? "Functional ADL Needs &amp; Hours Allocation" :
                        currentStep === 3 ? "Bedside Notes &amp; AI DHS 107.112 Narrative" :
                        currentStep === 4 ? "Review Summary &amp; Digital E-Signature" :
                        "Submit, Cryptographic Seal &amp; Export"
                      }
                    </div>
                  </div>
                  <div class="row" style="gap:4px">
                    ${[1, 2, 3, 4, 5].map((st) => `
                      <button type="button" class="nr-sso-trigger-pill" data-tt-go-step="${st}" style="padding:2px 8px;font-size:.68rem;${currentStep === st ? "background:var(--rachel-ai);color:#fff;font-weight:700" : (st < currentStep ? "background:#e2e8f0;font-weight:600" : "opacity:.6")}">
                        ${st < currentStep ? "✓" : st}
                      </button>
                    `).join("")}
                  </div>
                </div>

                ${currentStep === 1 ? `
                  <!-- Step 1: Member Demographics & Provider Credentials -->
                  <div style="display:flex;flex-direction:column;gap:8px">
                    <div style="padding:10px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px">
                      <strong style="font-size:.84rem;color:#1e293b">Let's verify ${selectedClient.name}'s ForwardHealth Title XIX enrollment:</strong>
                      <p class="muted" style="font-size:.72rem;margin:4px 0 8px">
                        Wisconsin Medicaid Personal Care requires an active Title XIX or BadgerCare Plus enrollment, billing provider certification under Wis. Admin. Code § DHS 105.17, and a valid 30-day physician face-to-face.
                      </p>
                      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:.75rem">
                        <div><strong>ForwardHealth MID:</strong> <code class="tnum">${selectedClient.mid}</code></div>
                        <div><strong>Benefit Program:</strong> ${selectedClient.program}</div>
                        <div><strong>Date of Birth:</strong> ${selectedClient.dob}</div>
                        <div><strong>Attending Physician:</strong> ${selectedClient.physician} (NPI 1487293012)</div>
                        <div><strong>30-Day MD F2F:</strong> <span class="chip" style="color:#059669">${selectedClient.f2fDate} (${selectedClient.f2fStatus})</span></div>
                        <div><strong>Billing Agency:</strong> Heritage Health Services LLC (WI-PCA-44910)</div>
                      </div>
                    </div>
                    <div class="row between" style="margin-top:12px">
                      <span></span>
                      <nord-button size="s" variant="primary" data-tt-go-step="2">Next: Functional ADL Needs &rarr;</nord-button>
                    </div>
                  </div>
                ` : currentStep === 2 ? `
                  <!-- Step 2: Functional ADL Needs & Hours Allocation -->
                  <div style="display:flex;flex-direction:column;gap:8px">
                    <div style="font-size:.75rem;margin-bottom:4px;color:#475569">
                      Answer the 4 statutory questions below to calculate the maximum justifiable T1019 hours under <strong>Wis. Admin. Code § DHS 107.112</strong>:
                    </div>
                    ${TURBOTAX_QUESTIONS.map((q) => {
                      const currentVal = wiz.answers[q.id];
                      return `
                        <div style="padding:8px 10px;border:1px solid var(--n-color-border,#d5d9de);border-radius:8px;background:var(--n-color-background,#f4f5f7)">
                          <div style="font-size:.68rem;font-weight:700;color:var(--rachel-ai);text-transform:uppercase">${q.step}</div>
                          <strong style="font-size:.8rem;display:block;margin:2px 0 3px">${q.question}</strong>
                          <div class="muted" style="font-size:.69rem;margin-bottom:5px">💡 <em>${q.statutoryHint}</em></div>
                          <select class="nr-input" data-tt-question="${q.id}" style="font-size:.74rem;font-weight:600">
                            ${q.options.map((opt, oi) => `
                              <option value="${oi}" ${String(oi) === String(currentVal) ? "selected" : ""}>
                                ${opt.label}
                              </option>
                            `).join("")}
                          </select>
                        </div>
                      `;
                    }).join("")}
                    <div class="row between" style="margin-top:12px">
                      <nord-button size="s" data-tt-go-step="1">&larr; Back: Demographics</nord-button>
                      <nord-button size="s" variant="primary" data-tt-go-step="3">Next: Bedside Notes &amp; AI Justification &rarr;</nord-button>
                    </div>
                  </div>
                ` : currentStep === 3 ? `
                  <!-- Step 3: Bedside Notes & AI Justification -->
                  <div style="display:flex;flex-direction:column;gap:8px">
                    <div class="row between">
                      <strong style="font-size:.82rem">Clinical Documentation &amp; AI Narrative Synthesizer</strong>
                      <nord-button size="s" variant="primary" id="nr-summarize-notes-btn">${icon("spark")}&nbsp;Synthesize DHS 107.112 Justification</nord-button>
                    </div>
                    <label style="font-size:.71rem;font-weight:600;display:block">Raw Field RN / Bedside Notes:</label>
                    <textarea id="nr-raw-nurse-note" class="nr-input" rows="4" style="font-size:.75rem">${selectedClient.rawNurseNotes}</textarea>
                    <label style="font-size:.71rem;font-weight:600;display:block;color:var(--rachel-ai)">AI-Generated DHS 107.112 Medical Necessity Narrative (Fills Box 24 &amp; CMS-485):</label>
                    <div style="padding:8px 10px;border-radius:6px;background:var(--rachel-ai-bg);border:1px solid var(--n-color-border,#cbd5e1);font-size:.75rem;line-height:1.4">
                      ${selectedClient.aiSummarizedNarrative}
                    </div>
                    <div class="row between" style="margin-top:12px">
                      <nord-button size="s" data-tt-go-step="2">&larr; Back: Functional Needs</nord-button>
                      <nord-button size="s" variant="primary" data-tt-go-step="4">Next: Review &amp; Digital E-Sign &rarr;</nord-button>
                    </div>
                  </div>
                ` : currentStep === 4 ? `
                  <!-- Step 4: Digital E-Sign -->
                  <div style="display:flex;flex-direction:column;gap:8px">
                    <div style="padding:8px 10px;background:#f0fdf4;border:1px solid #86efac;border-radius:6px;font-size:.74rem">
                      <strong>Review Summary:</strong> ${selectedClient.name} &bull; ForwardHealth MID ${selectedClient.mid} &bull; Authorized: <strong>${maxHours} hrs/wk (${maxUnits} u/wk T1019)</strong>
                    </div>
                    <div style="background:#fffbeb;border:1px solid #f59e0b;border-radius:8px;padding:10px;display:flex;flex-direction:column;gap:6px">
                      <div class="row between">
                        <strong style="color:#92400e;font-size:.82rem">${icon("signature")}&nbsp;Authorized Digital E-Signature Pad</strong>
                        <nord-badge variant="warning">Awaiting Signature</nord-badge>
                      </div>
                      <div class="muted" style="font-size:.71rem">Sign below via touchscreen/mouse or click "Adopt /s/ Signature":</div>
                      <canvas id="nr-esign-canvas" width="460" height="85" style="border:1px dashed #d97706;border-radius:6px;background:#fff;touch-action:none;cursor:crosshair;width:100%"></canvas>
                      <div class="row between" style="flex-wrap:wrap;gap:6px">
                        <div class="row" style="gap:4px;align-items:center">
                          <label style="font-size:.71rem;font-weight:600">Signer Role:</label>
                          <select id="nr-esign-role-select" class="nr-input" style="font-size:.73rem;padding:2px 6px">
                            <option value="Dr. Robert Chen, MD (Physician · NPI 1487293012)">Dr. Robert Chen, MD (Physician)</option>
                            <option value="Patricia Nolan, RN, BSN (Supervising RN · WI-RN-48192)">Patricia Nolan, RN, BSN (Supervising RN)</option>
                            <option value="${selectedClient.name} (Client / Legal Representative)">${selectedClient.name} (Client/Guardian)</option>
                            <option value="Rachel Vance, Administrator (Heritage Health Services LLC)">Rachel Vance (Agency Administrator)</option>
                          </select>
                        </div>
                        <div class="row" style="gap:4px">
                          <nord-button size="s" id="nr-clear-canvas-btn">Clear</nord-button>
                          <nord-button size="s" id="nr-adopt-sig-btn">Adopt /s/</nord-button>
                          <nord-button size="s" variant="primary" id="nr-confirm-sign-btn">${icon("shield")}&nbsp;Sign &amp; Seal</nord-button>
                        </div>
                      </div>
                    </div>
                    <div class="row between" style="margin-top:12px">
                      <nord-button size="s" data-tt-go-step="3">&larr; Back: Notes</nord-button>
                      <nord-button size="s" variant="primary" data-tt-go-step="5">Proceed to Submit &amp; Seal &rarr;</nord-button>
                    </div>
                  </div>
                ` : `
                  <!-- Step 5: Submit, Cryptographic Seal & Export -->
                  <div style="display:flex;flex-direction:column;gap:8px">
                    <div style="background:#ecfdf5;border:1px solid #10b981;border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:6px">
                      <div class="row between">
                        <strong style="color:#065f46;font-size:.88rem">${icon("shield")}&nbsp;ASSESSMENT COMPLETE &amp; CRYPTOGRAPHICALLY SEALED</strong>
                        <nord-badge variant="success">ForwardHealth Ready</nord-badge>
                      </div>
                      <p style="font-size:.75rem;color:#047857;margin:0">
                        The prior authorization packet for <strong>${selectedClient.name} (MID ${selectedClient.mid})</strong> has been verified against Wisconsin Medicaid Title XIX criteria. Authorized: <strong>${maxHours} hrs/wk (${maxUnits} units/wk T1019)</strong>.
                      </p>
                      <div style="font-size:.7rem;color:#065f46;line-height:1.4" class="tnum">
                        <strong>SHA-256 Seal:</strong> 0x${(selectedClient.mid || "4490112940").slice(-4)}9f4c7810e81a<br/>
                        <strong>E-Sign Status:</strong> UETA / ESIGN Compliant (Signed by Patricia Nolan, RN &amp; Dr. Robert Chen, MD)<br/>
                        <strong>ForwardHealth Portal Status:</strong> Ready for 837P / PA Submission
                      </div>
                    </div>
                    <div class="row" style="flex-wrap:wrap;gap:6px;margin-top:6px">
                      <nord-button size="s" variant="primary" id="nr-autofill-save-ehr-btn">
                        ${icon("shield")}&nbsp;Save to Client EHR Chart
                      </nord-button>
                      <nord-button size="s" data-tt-go-step="1">
                        🔄 Start Another Assessment
                      </nord-button>
                      <nord-button size="s" data-switch-tab="pcst-gateway">
                        ${icon("route")}&nbsp;Open PCST Gateway
                      </nord-button>
                    </div>
                  </div>
                `}
              </nord-card>
            `}

            <!-- Right Column: Official ForwardHealth Prior Auth Forms & AcroForm Autofill Studio -->
            <nord-card padding="m">
              <div class="row between" style="flex-wrap:wrap;gap:6px;margin-bottom:8px">
                <span class="badge-ai">${icon("doc")} Step 3 · Official State Prior Auth AcroForm Engine</span>
                <nord-badge variant="success">WI ForwardHealth Verified</nord-badge>
              </div>

              <!-- Official State Blank Forms Download Strip -->
              <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:8px;padding:8px 10px;margin-bottom:10px">
                <div class="row between" style="flex-wrap:wrap;gap:6px">
                  <div style="font-size:.72rem;font-weight:700;color:#166534;display:flex;align-items:center;gap:4px">
                    ${icon("shield")} Official State of Wisconsin Blank AcroForm PDFs:
                  </div>
                  <div class="row" style="flex-wrap:wrap;gap:4px">
                    <a href="/forms/f11018_pa_rf.pdf" download="ForwardHealth_PA_RF_F-11018.pdf" target="_blank" class="nr-sso-trigger-pill" style="font-size:.68rem;padding:2px 7px;background:#fff;border:1px solid #cbd5e1;text-decoration:none">
                      ${icon("doc")} PA/RF F-11018 (2.4MB)
                    </a>
                    <a href="/forms/f11133_pcst.pdf" download="Wisconsin_PCST_F-11133.pdf" target="_blank" class="nr-sso-trigger-pill" style="font-size:.68rem;padding:2px 7px;background:#fff;border:1px solid #cbd5e1;text-decoration:none">
                      ${icon("doc")} PCST F-11133 (1.1MB)
                    </a>
                    <a href="/forms/f11136_pc_addendum.pdf" download="Wisconsin_PC_Addendum_F-11136.pdf" target="_blank" class="nr-sso-trigger-pill" style="font-size:.68rem;padding:2px 7px;background:#fff;border:1px solid #cbd5e1;text-decoration:none">
                      ${icon("doc")} Addendum F-11136 (195KB)
                    </a>
                    <a href="/forms/f11134_provider_acknowledgement.pdf" download="Wisconsin_PA_Provider_Ack_F-11134.pdf" target="_blank" class="nr-sso-trigger-pill" style="font-size:.68rem;padding:2px 7px;background:#fff;border:1px solid #cbd5e1;text-decoration:none">
                      ${icon("doc")} Ack F-11134 (57KB)
                    </a>
                  </div>
                </div>
              </div>

              <!-- Document Selector Tabs -->
              <div class="row" style="flex-wrap:wrap;gap:5px;margin-bottom:10px">
                ${OFFICIAL_FORWARDHEALTH_FORMS.map((docItem) => `
                  <button type="button" class="nr-sso-trigger-pill" data-pdf-template="${docItem.id}" style="${activePdfTemplateId === docItem.id ? "background:var(--rachel-ai);color:#fff" : ""}">
                    ${icon("doc")} ${docItem.shortLabel}
                    <span style="opacity:.8;font-size:.62rem;margin-left:2px">(${docItem.badge.split(" ")[0]})</span>
                  </button>
                `).join("")}
              </div>

              <!-- Live Auto-Filled PDF Document Preview Sheet -->
              <div style="border:2px solid #334155;border-radius:8px;padding:12px;background:var(--n-color-surface,#fff);font-size:.75rem;display:flex;flex-direction:column;gap:8px">
                <div class="row between" style="border-bottom:2px solid #1e293b;padding-bottom:6px">
                  <div>
                    <div style="font-size:.66rem;text-transform:uppercase;letter-spacing:.05em;color:#64748b;font-weight:700">State of Wisconsin DHS / ForwardHealth Official AcroForm</div>
                    <strong style="font-size:.92rem">${activePdfTemplateId} — Auto-Filled from Clinical EHR/CRM</strong>
                  </div>
                  <div class="row" style="gap:4px">
                    <nord-badge variant="success">AUTO-FILLED</nord-badge>
                    ${(() => {
                      const sigKey = `${selectedClient.clientId}_${activePdfTemplateId}`;
                      const curSig = s.turboTaxWizard && s.turboTaxWizard.signedDocuments && s.turboTaxWizard.signedDocuments[sigKey];
                      return curSig ? '<nord-badge variant="success">SEALED</nord-badge>' : '<nord-badge variant="warning">AWAITING E-SIGN</nord-badge>';
                    })()}
                  </div>
                </div>

                ${activePdfTemplateId === "PA/RF F-11018" ? `
                  <!-- Section I: Provider Information -->
                  <div style="background:var(--n-color-background,#f8fafc);padding:8px;border-radius:6px;display:flex;flex-direction:column;gap:4px">
                    <div style="font-size:.68rem;font-weight:700;color:var(--rachel-ai);text-transform:uppercase">Section I — Billing Provider Information (Wis. Admin. Code § DHS 105.17)</div>
                    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px">
                      <div><strong>Billing Provider:</strong> Heritage Health Services LLC</div>
                      <div><strong>Provider Number / MID:</strong> <code class="tnum">WI-PCA-44910</code></div>
                      <div><strong>Taxonomy Code:</strong> <code class="tnum">251E00000X</code></div>
                      <div><strong>Process Type:</strong> <code class="tnum">121 (Personal Care Services)</code></div>
                      <div><strong>Address:</strong> 100 E Wisconsin Ave, Suite 400, Milwaukee, WI 53202</div>
                      <div><strong>Phone Number:</strong> (414) 555-0192</div>
                    </div>
                  </div>

                  <!-- Section II: Member Information -->
                  <div style="background:var(--n-color-background,#f8fafc);padding:8px;border-radius:6px;display:flex;flex-direction:column;gap:4px">
                    <div style="font-size:.68rem;font-weight:700;color:var(--rachel-ai);text-transform:uppercase">Section II — ForwardHealth Member Information</div>
                    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px">
                      <div><strong>Member Name:</strong> ${selectedClient.name}</div>
                      <div><strong>Member ID Number:</strong> <code class="tnum">${selectedClient.mid}</code></div>
                      <div><strong>Address:</strong> 2841 N Cramer St, Milwaukee, WI 53211</div>
                      <div><strong>Date of Birth:</strong> ${selectedClient.dob} · ${selectedClient.program}</div>
                    </div>
                  </div>

                  <!-- Section III: Prescribing Provider & Diagnosis -->
                  <div style="background:var(--n-color-background,#f8fafc);padding:8px;border-radius:6px;display:flex;flex-direction:column;gap:4px">
                    <div style="font-size:.68rem;font-weight:700;color:var(--rachel-ai);text-transform:uppercase">Section III — Prescribing Physician &amp; Clinical Diagnoses</div>
                    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px">
                      <div><strong>Prescribing Provider:</strong> ${selectedClient.physician}</div>
                      <div><strong>Physician NPI:</strong> <code class="tnum">1487293012</code></div>
                      <div><strong>Primary Diagnosis:</strong> <span class="chip">${selectedClient.diagnoses[0]?.code} — ${selectedClient.diagnoses[0]?.desc}</span></div>
                      <div><strong>Secondary Diagnosis:</strong> <span class="chip">${selectedClient.diagnoses[1]?.code || "I10"} — ${selectedClient.diagnoses[1]?.desc || "Hypertension"}</span></div>
                      <div><strong>Requested PA Start Date:</strong> 2026-11-01</div>
                      <div><strong>30-Day MD F2F Status:</strong> ${selectedClient.f2fDate} (${selectedClient.f2fStatus})</div>
                    </div>
                  </div>

                  <!-- Section IV: Service Lines & Hours Allocation -->
                  <div style="padding:8px;border:1px dashed var(--rachel-ai);border-radius:6px;background:var(--rachel-ai-bg)">
                    <div class="row between">
                      <div>
                        <strong style="color:var(--rachel-ai)">Section IV — Prior Authorization Service Line: T1019 (Personal Care)</strong>
                        <div class="muted" style="font-size:.7rem">Modifiers: U1 (Registered Nurse Supervised) · TV (Holiday/Weekend Variance) · POS 12 (Home)</div>
                      </div>
                      <div class="tnum" style="font-size:.9rem;font-weight:700;color:var(--rachel-ai);text-align:right">
                        ${maxHours} hrs/wk (${maxUnits} units/wk)<br/>
                        <span style="font-size:.7rem;font-weight:400;color:#64748b">Total: ${maxUnits * 16} units / 16 wks · $${(maxUnits * 16 * 8.00).toLocaleString()}.00</span>
                      </div>
                    </div>
                  </div>

                  <!-- Section V: Box 24 Medical Necessity Justification -->
                  <div style="padding:8px;background:var(--n-color-background,#f8fafc);border-radius:6px">
                    <strong style="font-size:.72rem;color:#475569;display:block;margin-bottom:3px">Box 24 — DHS 107.112 Medical Necessity Justification (Auto-Synthesized):</strong>
                    <div style="font-size:.73rem;line-height:1.4">
                      ${selectedClient.aiSummarizedNote || selectedClient.aiSummarizedNarrative || "Client requires medically necessary personal care assistance with bathing, dressing, and safe walker transfers under Wis. Admin. Code § DHS 107.112."}
                    </div>
                  </div>
                ` : activePdfTemplateId === "Provider Ack F-11134" ? `
                  <!-- F-11134 Provider Acknowledgement -->
                  <div style="background:var(--n-color-background,#f8fafc);padding:10px;border-radius:6px;display:flex;flex-direction:column;gap:6px">
                    <div style="font-size:.68rem;font-weight:700;color:var(--rachel-ai);text-transform:uppercase">ForwardHealth Form F-11134 Official AcroForm Fields</div>
                    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px">
                      <div><strong>Provider Number:</strong> <code class="tnum">WI-PCA-44910</code></div>
                      <div><strong>Personal Care Provider Name:</strong> Heritage Health Services LLC</div>
                      <div><strong>Member ID:</strong> <code class="tnum">${selectedClient.mid}</code></div>
                      <div><strong>Name — Member:</strong> ${selectedClient.name}</div>
                    </div>
                    <div style="margin-top:6px;padding:8px;background:#fff;border:1px solid #cbd5e1;border-radius:6px;font-size:.72rem;line-height:1.35">
                      <strong>Statutory Acknowledgement:</strong> The personal care services provider certifies that an initial assessment was completed, the member requires personal care services as outlined in the plan of care, and all services meet Wis. Admin. Code § DHS 105.17 and § DHS 107.112.
                    </div>
                  </div>
                ` : activePdfTemplateId === "WI PCST F-11133" ? `
                  <!-- F-11133 PCST Screening Tool -->
                  <div style="background:var(--n-color-background,#f8fafc);padding:10px;border-radius:6px;display:flex;flex-direction:column;gap:6px">
                    <div style="font-size:.68rem;font-weight:700;color:var(--rachel-ai);text-transform:uppercase">Wisconsin PCST Form F-11133 — Clinical Functional Scores</div>
                    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px">
                      <div><strong>Screening Agency:</strong> Heritage Health Services LLC</div>
                      <div><strong>Screening RN:</strong> Patricia Nolan, RN (WI-RN-48192)</div>
                      <div><strong>Member Name / ID:</strong> ${selectedClient.name} (${selectedClient.mid})</div>
                      <div><strong>Screen Completion Date:</strong> 2026-11-01</div>
                    </div>
                    <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;margin-top:4px;text-align:center">
                      <div style="padding:6px;background:#fff;border:1px solid #cbd5e1;border-radius:6px"><span style="display:block;font-size:.68rem;color:#64748b">Bathing</span><strong style="color:var(--rachel-ai)">Score 3/4</strong></div>
                      <div style="padding:6px;background:#fff;border:1px solid #cbd5e1;border-radius:6px"><span style="display:block;font-size:.68rem;color:#64748b">Dressing</span><strong style="color:var(--rachel-ai)">Score 3/4</strong></div>
                      <div style="padding:6px;background:#fff;border:1px solid #cbd5e1;border-radius:6px"><span style="display:block;font-size:.68rem;color:#64748b">Toileting</span><strong style="color:var(--rachel-ai)">Score 2/4</strong></div>
                      <div style="padding:6px;background:#fff;border:1px solid #cbd5e1;border-radius:6px"><span style="display:block;font-size:.68rem;color:#64748b">Transfer</span><strong style="color:var(--rachel-ai)">Score 2/4</strong></div>
                      <div style="padding:6px;background:#fff;border:1px solid #cbd5e1;border-radius:6px"><span style="display:block;font-size:.68rem;color:#64748b">Eating</span><strong style="color:var(--rachel-ai)">Score 1/4</strong></div>
                    </div>
                    <div style="padding:6px 8px;background:var(--rachel-ai-bg);border-radius:6px;margin-top:4px">
                      <strong>Allocated T1019 Personal Care:</strong> ${maxHours} hrs/wk (${maxUnits} units/wk)
                    </div>
                  </div>
                ` : activePdfTemplateId === "PC Addendum F-11136" ? `
                  <!-- F-11136 Personal Care Addendum -->
                  <div style="background:var(--n-color-background,#f8fafc);padding:10px;border-radius:6px;display:flex;flex-direction:column;gap:6px">
                    <div style="font-size:.68rem;font-weight:700;color:var(--rachel-ai);text-transform:uppercase">Personal Care Addendum Form F-11136 Task Breakdown</div>
                    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px">
                      <div><strong>Member Name:</strong> ${selectedClient.name}</div>
                      <div><strong>ForwardHealth MID:</strong> <code class="tnum">${selectedClient.mid}</code></div>
                      <div><strong>1. Morning Bathing &amp; Shower Bench:</strong> 45 min/day</div>
                      <div><strong>2. Dressing &amp; Compression Socks:</strong> 30 min/day</div>
                      <div><strong>3. Walker Standby &amp; Gait Belt Transfers:</strong> 60 min/day</div>
                      <div><strong>4. Diabetic Meal Prep &amp; Reminders:</strong> 45 min/day</div>
                    </div>
                  </div>
                ` : `
                  <!-- CMS-485 Plan of Care -->
                  <div style="background:var(--n-color-background,#f8fafc);padding:10px;border-radius:6px;display:flex;flex-direction:column;gap:6px">
                    <div style="font-size:.68rem;font-weight:700;color:var(--rachel-ai);text-transform:uppercase">CMS-485 Home Health Certification and Plan of Care</div>
                    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px">
                      <div><strong>Patient Name:</strong> ${selectedClient.name}</div>
                      <div><strong>HI Claim / Medicaid ID:</strong> <code class="tnum">${selectedClient.mid}</code></div>
                      <div><strong>Cert Period:</strong> 2026-11-01 to 2026-12-31</div>
                      <div><strong>Attending Physician:</strong> ${selectedClient.physician} (NPI 1487293012)</div>
                      <div style="grid-column:span 2"><strong>Discipline Orders:</strong> Personal Care Worker assistance with Bathing, Dressing, Safe Mobility 7 days/week (T1019)</div>
                    </div>
                  </div>
                `}

                <!-- Interactive E-Signature Pad Section -->
                ${(() => {
                  const sigKey = `${selectedClient.clientId}_${activePdfTemplateId}`;
                  const curSig = s.turboTaxWizard && s.turboTaxWizard.signedDocuments && s.turboTaxWizard.signedDocuments[sigKey];
                  const activeFormItem = OFFICIAL_FORWARDHEALTH_FORMS.find((f) => f.id === activePdfTemplateId) || OFFICIAL_FORWARDHEALTH_FORMS[0];

                  if (curSig) {
                    return `
                      <div style="background:#ecfdf5;border:1px solid #10b981;border-radius:8px;padding:10px;display:flex;flex-direction:column;gap:4px">
                        <div class="row between">
                          <strong style="color:#065f46;font-size:.82rem">${icon("signature")}&nbsp;DIGITALLY SIGNED &amp; CRYPTOGRAPHICALLY SEALED</strong>
                          <nord-badge variant="success">UETA / ESIGN Compliant</nord-badge>
                        </div>
                        <div style="font-size:.73rem;color:#047857">
                          <strong>Signer:</strong> ${curSig.signer} (${curSig.role}) &bull; <strong>Timestamp:</strong> ${curSig.signedAt}
                        </div>
                        <div style="font-size:.69rem;color:#065f46" class="tnum">
                          <strong>Attestation Seal:</strong> ${curSig.sha256} &bull; <strong>DID:</strong> ${curSig.did}
                        </div>
                        <div class="row" style="margin-top:6px;gap:6px;flex-wrap:wrap">
                          <nord-button size="s" id="nr-resign-btn">Clear &amp; Re-Sign</nord-button>
                          <nord-button size="s" variant="primary" id="nr-view-signed-state-pdf-btn" style="background:#059669;display:inline-flex;align-items:center;gap:4px">
                            ${icon("eye")}&nbsp;View Signed PDF in Viewer
                          </nord-button>
                          ${activeFormItem.file ? `
                            <a href="${activeFormItem.file}" download="${activeFormItem.downloadName}" target="_blank" class="nr-sso-trigger-pill" style="font-size:.72rem;background:#059669;color:#fff;text-decoration:none;display:inline-flex;align-items:center;gap:4px">
                              ${icon("doc")}&nbsp;Download Signed State PDF (${activeFormItem.size})
                            </a>
                          ` : ""}
                        </div>
                      </div>
                    `;
                  } else {
                    return `
                      <div style="background:#fffbeb;border:1px solid #f59e0b;border-radius:8px;padding:10px;display:flex;flex-direction:column;gap:6px">
                        <div class="row between">
                          <strong style="color:#92400e;font-size:.82rem">${icon("signature")}&nbsp;Authorized Digital E-Signature Pad</strong>
                          <nord-badge variant="warning">Awaiting Signature</nord-badge>
                        </div>
                        <div class="muted" style="font-size:.71rem">
                          Sign freehand below using touchscreen or mouse, or tap "Adopt /s/ Signature" for instant one-touch signing:
                        </div>

                        <canvas id="nr-esign-canvas" width="460" height="85" style="border:1px dashed #d97706;border-radius:6px;background:#fff;touch-action:none;cursor:crosshair;width:100%"></canvas>

                        <div class="row between" style="flex-wrap:wrap;gap:6px">
                          <div class="row" style="gap:4px;align-items:center">
                            <label style="font-size:.71rem;font-weight:600">Signer Role:</label>
                            <select id="nr-esign-role-select" class="nr-input" style="font-size:.73rem;padding:2px 6px">
                              <option value="Dr. Robert Chen, MD (Physician · NPI 1487293012)">Dr. Robert Chen, MD (Physician)</option>
                              <option value="Patricia Nolan, RN, BSN (Supervising RN · WI-RN-48192)">Patricia Nolan, RN, BSN (Supervising RN)</option>
                              <option value="${selectedClient.name} (Client / Legal Representative)">${selectedClient.name} (Client/Guardian)</option>
                              <option value="Rachel Vance, Administrator (Heritage Health Services LLC)">Rachel Vance (Agency Administrator)</option>
                            </select>
                          </div>
                          <div class="row" style="gap:4px">
                            <nord-button size="s" id="nr-clear-canvas-btn">Clear Pad</nord-button>
                            <nord-button size="s" id="nr-adopt-sig-btn">Adopt /s/ Signature</nord-button>
                            <nord-button size="s" variant="primary" id="nr-confirm-sign-btn">${icon("shield")}&nbsp;Sign &amp; Seal AcroForm</nord-button>
                          </div>
                        </div>
                      </div>
                    `;
                  }
                })()}

                <div class="row between" style="padding-top:6px;border-top:1px solid var(--n-color-border,#d5d9de);font-size:.71rem">
                  <span><strong>Form Spec:</strong> Wisconsin DHS Division of Medicaid Services &bull; Title XIX Personal Care</span>
                  <span class="tnum">SHA-256 Seal: 0x${(selectedClient.mid || "4490112940").slice(-4)}9f4c&hellip;e81a</span>
                </div>
              </div>

              <!-- 1-Click Auto-Fill All & Dispatch Actions -->
              <div class="row" style="flex-wrap:wrap;gap:6px;margin-top:10px">
                <nord-button size="s" variant="primary" id="nr-view-live-pdf-btn" style="background:#0284c7">
                  ${icon("eye")}&nbsp;View Filled PDF in Viewer
                </nord-button>
                <nord-button size="s" variant="primary" id="nr-autofill-save-ehr-btn">
                  ${icon("shield")}&nbsp;Auto-Fill &amp; Save to EHR Vault
                </nord-button>
                ${(() => {
                  const activeFormItem = OFFICIAL_FORWARDHEALTH_FORMS.find((f) => f.id === activePdfTemplateId) || OFFICIAL_FORWARDHEALTH_FORMS[0];
                  return activeFormItem.file ? `
                    <a href="${activeFormItem.file}" download="${activeFormItem.downloadName}" target="_blank" class="nr-sso-trigger-pill" style="font-size:.75rem;padding:6px 12px;background:#3b82f6;color:#fff;text-decoration:none;display:inline-flex;align-items:center;gap:4px;border-radius:6px">
                      ${icon("doc")}&nbsp;Download Filled State PDF
                    </a>
                  ` : "";
                })()}
                <nord-button size="s" id="nr-autofill-send-esign-btn">
                  ${icon("send")}&nbsp;Send for E-Sig + SMS Dispatch
                </nord-button>
                <nord-button size="s" data-switch-tab="ehr-crm">
                  ${icon("heart")}&nbsp;View Saved EHR Vault (${selectedClient.savedFiles.length})
                </nord-button>
              </div>
            </nord-card>
          </div>

          ${renderTabScreenGallery(surfaceKey, "turbotax-pdf", callbacks.onOpenMock)}
        </nord-stack>
      </div>
    `;

    wireTurboTaxAndPdfHandlers(container, tabId, callbacks, surfaceKey, selectedClient, maxHours, maxUnits);
    wireGalleryButtons(container, callbacks.onOpenMock);
    return;
  }

  // --------------------------------------------------------------------------
  // TAB: WISCONSIN FORWARDHEALTH PCST GATEWAY & INTER-AGENCY TRANSFER MODULE
  // --------------------------------------------------------------------------
  if (tabId === "pcst-gateway") {
    const pcst = s.pcstGateway || {};
    const subTab = pcst.activeSubTab || "generate";
    const selectedClient = s.ehrCrmRecords[pcst.selectedClientId || "c-arthur"] || s.ehrCrmRecords["c-arthur"];
    const clientEntries = Object.values(s.ehrCrmRecords);

    // ADL scoring calculations under Wis. Admin. Code § DHS 107.112
    const adlMap = {
      bathing: [0, 20, 35, 50, 60],
      dressing: [0, 15, 25, 35, 45],
      toileting: [0, 15, 30, 45, 60],
      transferring: [0, 15, 30, 45, 60],
      mobility: [0, 10, 20, 35, 50],
      eating: [0, 10, 20, 35, 45],
    };

    let dailyMin = 0;
    Object.keys(adlMap).forEach((k) => {
      const score = (pcst.adlScores && pcst.adlScores[k]) || 0;
      dailyMin += adlMap[k][score] || 0;
    });

    let calcHours = (dailyMin * 7) / 60.0;
    if (pcst.adlScores && pcst.adlScores.behaviors_bonus) calcHours += 3.5;
    if (pcst.adlScores && pcst.adlScores.delegated_nursing_acts) {
      calcHours += pcst.adlScores.delegated_nursing_acts.length * 2.0;
    }
    calcHours = +calcHours.toFixed(1);
    const calcUnits = Math.round(calcHours * 4);

    container.innerHTML = `
      <div style="${wrapStyle}">
        <nord-stack gap="m">
          <nord-card padding="m">
            <div class="row between" style="flex-wrap:wrap;gap:10px">
              <div>
                <span class="badge-ai">${icon("route")} Wisconsin ForwardHealth PCST Gateway (Wis. Admin. Code § DHS 105.17 &amp; § DHS 107.112)</span>
                <h2 style="margin:4px 0 2px;font-size:${isMobileParity ? "1.05rem" : "1.22rem"}">
                  Statutory PCST Generator · Inter-Agency Transfer Engine · Playwright ForwardHealth Bridge
                </h2>
                <p class="muted" style="margin:0;font-size:.78rem">
                  Wraps around the Wisconsin Personal Care Screening Tool (Form F-11133) to automate statutory ADL calculations, execute seamless inter-agency transfers under Wis. Admin. Code § DHS 105.17 without re-screening, and sync with ForwardHealth.
                </p>
              </div>
              <div class="row" style="gap:6px;flex-wrap:wrap">
                <button
                  type="button"
                  id="btn-pcst-gear-config"
                  style="padding:4px 10px;font-size:.74rem;background:#f8fafc;color:#0284c7;border:1px solid #bae6fd;border-radius:6px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;gap:4px"
                >
                  ${icon("settings")}&nbsp;Configure PCST
                </button>
                <a href="/forms/f11133_pcst.pdf" download="Wisconsin_PCST_F-11133.pdf" target="_blank" class="nr-sso-trigger-pill" style="font-size:.75rem;padding:4px 10px;background:#fff;border:1px solid #cbd5e1;text-decoration:none">
                  ${icon("doc")}&nbsp;Download Blank Form F-11133 (1.1MB)
                </a>
              </div>
            </div>

            <!-- Sub-tab segmented bar -->
            <div class="row" style="gap:6px;margin-top:12px;border-top:1px solid var(--n-color-border,#cbd5e1);padding-top:10px;flex-wrap:wrap">
              <button type="button" class="nr-sso-trigger-pill ${subTab === "generate" ? "active-pill" : ""}" data-pcst-subtab="generate" style="${subTab === "generate" ? "background:var(--rachel-ai);color:#fff;font-weight:700" : "background:#fff"}">
                ${icon("spark")}&nbsp;1. Generate New PCST Screen
              </button>
              <button type="button" class="nr-sso-trigger-pill ${subTab === "transfer" ? "active-pill" : ""}" data-pcst-subtab="transfer" style="${subTab === "transfer" ? "background:var(--rachel-ai);color:#fff;font-weight:700" : "background:#fff"}">
                ${icon("sync")}&nbsp;2. Inter-Agency PCST Transfer (DHS 105.17)
              </button>
              <button type="button" class="nr-sso-trigger-pill ${subTab === "registry" ? "active-pill" : ""}" data-pcst-subtab="registry" style="${subTab === "registry" ? "background:var(--rachel-ai);color:#fff;font-weight:700" : "background:#fff"}">
                ${icon("shield")}&nbsp;3. State Audit Registry (${pcst.registry ? pcst.registry.length : 3})
              </button>
            </div>
          </nord-card>

          <!-- Sub-Tab Content -->
          ${subTab === "generate" ? `
            <!-- SUB-TAB 1: GENERATE NEW PCST -->
            <div class="grid ${isMobileParity ? "cols-1" : "cols-2"}">
              <!-- Left: Assessment Inputs & Functional ADL Scoring -->
              <nord-card padding="m">
                <div class="row between" style="margin-bottom:8px;flex-wrap:wrap;gap:8px">
                  <span class="badge-ai">${icon("check")}&nbsp;Wisconsin DHS 107.112 Clinical Functional Scoring</span>
                  <div class="row" style="gap:6px;align-items:center">
                    <button
                      type="button"
                      id="btn-pcst-fill-from-ehr"
                      style="padding:4px 10px;font-size:.72rem;background:#eff6ff;color:#1d4ed8;border:1px solid #93c5fd;border-radius:5px;cursor:pointer;font-weight:700;display:inline-flex;align-items:center;gap:4px"
                    >
                      ${icon("sparkles")}&nbsp;⚡ Fill ADL Scores from EHR
                    </button>
                    <label style="font-size:.72rem;font-weight:600">Client:</label>
                    <select id="nr-pcst-client-sel" class="nr-input" style="font-size:.74rem;padding:2px 6px">
                      ${clientEntries.map((c) => `
                        <option value="${c.clientId}" ${c.clientId === selectedClient.clientId ? "selected" : ""}>
                          ${c.name} (${c.mid})
                        </option>
                      `).join("")}
                    </select>
                  </div>
                </div>

                <!-- Screener RN (Autopopulated from Agency Profile) -->
                <div style="background:#f8fafc;padding:8px;border-radius:6px;border:1px solid #cbd5e1;margin-bottom:10px;display:grid;grid-template-columns:1fr 1fr;gap:6px">
                  <div>
                    <label style="font-size:.68rem;font-weight:600">Screening Agency (Agency Profile):</label>
                    <input type="text" class="nr-input" value="${s.agencyProfile?.name || 'Lakeshore Health Services LLC'}" readonly style="font-size:.72rem;padding:3px 6px;background:#e2e8f0"/>
                  </div>
                  <div>
                    <label style="font-size:.68rem;font-weight:600">Medicaid Billing Provider #:</label>
                    <input type="text" class="nr-input" value="${s.agencyProfile?.medicaidProviderNo || '1000849100'}" readonly style="font-size:.72rem;padding:3px 6px;background:#e2e8f0"/>
                  </div>
                  <div style="grid-column:span 2">
                    <label style="font-size:.68rem;font-weight:600">Screening Registered Nurse &amp; License Number:</label>
                    <input type="text" class="nr-input" id="nr-pcst-screener-rn" value="${s.agencyProfile?.supervisingRn || pcst.screeningRn || 'Rachel Green, RN (WI-RN-104829)'}" style="font-size:.72rem;padding:3px 6px"/>
                  </div>
                </div>

                <!-- ADL Grid -->
                <div style="display:flex;flex-direction:column;gap:8px">
                  <div style="font-size:.72rem;font-weight:700;color:var(--rachel-ai);text-transform:uppercase">Statutory ADL Independence Scores (0 = Indep, 4 = Total Depend):</div>
                  ${[
                    { key: "bathing", name: "1. Bathing & Showering", hint: "Shower chair, washcloth assistance, lower extremities", max: 4 },
                    { key: "dressing", name: "2. Upper & Lower Body Dressing", hint: "Compression socks, buttons, zippers, shoe placement", max: 4 },
                    { key: "toileting", name: "3. Toileting & Hygiene", hint: "Peri-care, commode transfers, incontinence cleansing", max: 4 },
                    { key: "transferring", name: "4. Bed / Chair / Walker Transfers", hint: "Gait belt support, sit-to-stand, mechanical lift standby", max: 4 },
                    { key: "mobility", name: "5. Locomotion & Indoor Mobility", hint: "Rolling walker pacing, fall risk mitigation, elevation changes", max: 4 },
                    { key: "eating", name: "6. Feeding & Meal Consumption", hint: "Plate setup, cutting food, choking precaution monitoring", max: 4 },
                  ].map((item) => {
                    const val = (pcst.adlScores && pcst.adlScores[item.key]) || 0;
                    const mins = adlMap[item.key][val] || 0;
                    return `
                      <div style="padding:6px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;display:flex;justify-content:space-between;align-items:center">
                        <div>
                          <strong style="font-size:.78rem;display:block">${item.name}</strong>
                          <span class="muted" style="font-size:.68rem">${item.hint}</span>
                        </div>
                        <div class="row" style="gap:6px;align-items:center">
                          <span style="font-size:.7rem;font-weight:700;color:var(--rachel-ai)">${mins} min/day</span>
                          <select class="nr-input" data-pcst-score="${item.key}" style="font-size:.74rem;padding:2px 6px;font-weight:600">
                            <option value="0" ${val === 0 ? "selected" : ""}>0: Indep (0m)</option>
                            <option value="1" ${val === 1 ? "selected" : ""}>1: Setup (15m)</option>
                            <option value="2" ${val === 2 ? "selected" : ""}>2: Limited (30m)</option>
                            <option value="3" ${val === 3 ? "selected" : ""}>3: Extensive (45m)</option>
                            <option value="4" ${val === 4 ? "selected" : ""}>4: Total (60m)</option>
                          </select>
                        </div>
                      </div>
                    `;
                  }).join("")}
                </div>

                <!-- Add-on bonuses -->
                <div style="margin-top:10px;padding:8px;background:#f1f5f9;border-radius:6px;display:flex;flex-direction:column;gap:6px">
                  <label style="font-size:.72rem;display:flex;align-items:center;gap:6px;font-weight:600">
                    <input type="checkbox" id="nr-pcst-behaviors-cb" ${pcst.adlScores && pcst.adlScores.behaviors_bonus ? "checked" : ""}/>
                    <span>Behaviors Bonus (+3.5 hrs/wk) &bull; Wandering, agitation, or resistance to care</span>
                  </label>
                  <div style="font-size:.7rem;font-weight:600;color:#475569">Delegated Nursing Acts (+2.0 hrs/wk each):</div>
                  <div class="row" style="gap:8px;flex-wrap:wrap">
                    ${["Catheter Care", "Bowel Program", "Wound Dressings", "Glucometer Protocol"].map((act) => {
                      const checked = (pcst.adlScores && pcst.adlScores.delegated_nursing_acts || []).includes(act);
                      return `
                        <label style="font-size:.7rem;display:flex;align-items:center;gap:4px">
                          <input type="checkbox" data-pcst-act="${act}" ${checked ? "checked" : ""}/>
                          <span>${act}</span>
                        </label>
                      `;
                    }).join("")}
                  </div>
                </div>
              </nord-card>

              <!-- Right: Live Allocation Meter, Justification & AcroForm Export -->
              <nord-card padding="m">
                <div class="row between" style="margin-bottom:8px">
                  <span class="badge-ai">${icon("doc")}&nbsp;Form F-11133 PCST Live Output</span>
                  <nord-badge variant="success">DHS 107.112 Calculated</nord-badge>
                </div>

                <!-- Hours meter -->
                <div style="padding:10px;background:var(--rachel-ai-bg);border:1px solid var(--rachel-ai);border-radius:8px;margin-bottom:10px">
                  <div class="row between">
                    <div>
                      <div style="font-size:.68rem;text-transform:uppercase;color:var(--rachel-ai);font-weight:700">Calculated Weekly T1019 Personal Care:</div>
                      <strong style="font-size:1.15rem;color:var(--rachel-ai)">${calcHours} hrs/week</strong>
                      <span class="muted" style="font-size:.74rem">(${calcUnits} 15-Minute Units / Week)</span>
                    </div>
                    <div style="text-align:right">
                      <div style="font-size:.68rem;color:#64748b">Daily Task Time:</div>
                      <strong style="font-size:.95rem">${dailyMin} min / day</strong>
                      <div style="font-size:.68rem;color:#059669">${((calcUnits * 16 * 8.00)).toLocaleString("en-US", { style: "currency", currency: "USD" })} / 16-wk PA</div>
                    </div>
                  </div>
                </div>

                <!-- Justification -->
                <label style="font-size:.71rem;font-weight:600;display:block;margin-bottom:2px">Wisconsin DHS 107.112 Medical Necessity Justification (Auto-Synthesized):</label>
                <div style="padding:8px 10px;border-radius:6px;background:#f8fafc;border:1px solid #cbd5e1;font-size:.73rem;line-height:1.4;margin-bottom:10px">
                  Wisconsin Medicaid Title XIX Personal Care Assessment for ${selectedClient.name} (MID ${selectedClient.mid}). Functional limitations require hands-on assistance across ADLs: Bathing Score ${pcst.adlScores ? pcst.adlScores.bathing : 3}/4, Dressing Score ${pcst.adlScores ? pcst.adlScores.dressing : 3}/4, Transfers Score ${pcst.adlScores ? pcst.adlScores.transferring : 2}/4. Calculated weekly allocation under Wis. Admin. Code § DHS 107.112: <strong>${calcHours} hrs/wk (${calcUnits} units/wk HCPCS T1019)</strong>.
                </div>

                <!-- E-Sign Pad for Screener RN -->
                <div style="background:#fffbeb;border:1px solid #f59e0b;border-radius:8px;padding:8px 10px;margin-bottom:10px">
                  <div class="row between" style="margin-bottom:4px">
                    <strong style="font-size:.76rem;color:#92400e">${icon("signature")}&nbsp;Screener RN Attestation &amp; Digital Seal</strong>
                    <span style="font-size:.68rem;color:#92400e">Wis. Admin. Code § DHS 105.17</span>
                  </div>
                  <canvas id="nr-pcst-esign-canvas" width="440" height="70" style="border:1px dashed #d97706;border-radius:4px;background:#fff;touch-action:none;cursor:crosshair;width:100%"></canvas>
                  <div class="row between" style="margin-top:4px">
                    <nord-button size="s" id="nr-pcst-clear-sig">Clear</nord-button>
                    <nord-button size="s" id="nr-pcst-adopt-sig">Adopt /s/ Patricia Nolan, RN</nord-button>
                  </div>
                </div>

                <!-- Action buttons -->
                <div class="row" style="gap:6px;flex-wrap:wrap">
                  <nord-button size="s" variant="primary" id="nr-generate-seal-pcst-btn">
                    ${icon("shield")}&nbsp;Generate, Seal &amp; Register PCST
                  </nord-button>
                  <a href="/forms/f11133_pcst.pdf" download="Wisconsin_PCST_F-11133_${selectedClient.mid}.pdf" target="_blank" class="nr-sso-trigger-pill" style="font-size:.75rem;padding:6px 12px;background:#059669;color:#fff;text-decoration:none;display:inline-flex;align-items:center;gap:4px;border-radius:6px">
                    ${icon("doc")}&nbsp;Download Filled Form F-11133 (1.1MB)
                  </a>
                </div>
              </nord-card>
            </div>
          ` : subTab === "transfer" ? `
            <!-- SUB-TAB 2: INTER-AGENCY PCST TRANSFER (DHS 105.17) -->
            <div class="grid ${isMobileParity ? "cols-1" : "cols-2"}">
              <!-- Left: Transfer Application Form -->
              <nord-card padding="m">
                <div class="row between" style="margin-bottom:8px">
                  <span class="badge-ai">${icon("sync")}&nbsp;Inter-Agency PCST Transfer Application</span>
                  <nord-badge variant="highlight">Wis. Admin. Code § DHS 105.17</nord-badge>
                </div>

                <div style="padding:8px 10px;background:#f0fdf4;border:1px solid #86efac;border-radius:6px;font-size:.73rem;line-height:1.35;margin-bottom:10px">
                  <strong>💡 Statutory Portability Rule:</strong> Under ForwardHealth and Wisconsin DHS 105.17 guidelines, an existing Personal Care Screening Tool assessment belongs to the member. When a member transitions to your agency, you may adopt the active PCST screen without conducting a redundant 3-hour RN re-assessment.
                </div>

                <div style="display:flex;flex-direction:column;gap:8px">
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
                    <div>
                      <label style="font-size:.68rem;font-weight:600">Member ForwardHealth MID:</label>
                      <input type="text" class="nr-input" id="nr-xfer-mid" value="${pcst.transferForm ? pcst.transferForm.memberMid : "4490112940"}" style="font-size:.73rem;padding:3px 6px"/>
                    </div>
                    <div>
                      <label style="font-size:.68rem;font-weight:600">Member Full Name:</label>
                      <input type="text" class="nr-input" id="nr-xfer-name" value="${pcst.transferForm ? pcst.transferForm.memberName : "Arthur Kowalski"}" style="font-size:.73rem;padding:3px 6px"/>
                    </div>
                  </div>

                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
                    <div>
                      <label style="font-size:.68rem;font-weight:600">Originating (Prior) Agency Name:</label>
                      <input type="text" class="nr-input" id="nr-xfer-source-agency" value="${pcst.transferForm ? pcst.transferForm.sourceAgencyName : "Lakeshore Home Health LLC"}" style="font-size:.73rem;padding:3px 6px"/>
                    </div>
                    <div>
                      <label style="font-size:.68rem;font-weight:600">Originating Medicaid Provider #:</label>
                      <input type="text" class="nr-input" id="nr-xfer-source-prov" value="${pcst.transferForm ? pcst.transferForm.sourceProviderNumber : "WI-PCA-88201"}" style="font-size:.73rem;padding:3px 6px"/>
                    </div>
                  </div>

                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
                    <div>
                      <label style="font-size:.68rem;font-weight:600">Receiving (New) Agency Provider #:</label>
                      <input type="text" class="nr-input" value="WI-PCA-44910 (Heritage Health Services LLC)" readonly style="font-size:.73rem;padding:3px 6px;background:#e2e8f0"/>
                    </div>
                    <div>
                      <label style="font-size:.68rem;font-weight:600">State PCST Screen ID Number:</label>
                      <input type="text" class="nr-input" id="nr-xfer-screen-id" value="${pcst.transferForm ? pcst.transferForm.screenId : "WI-PCST-2026-B819-2940"}" style="font-size:.73rem;padding:3px 6px"/>
                    </div>
                  </div>

                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
                    <div>
                      <label style="font-size:.68rem;font-weight:600">Effective Transfer Date:</label>
                      <input type="date" class="nr-input" id="nr-xfer-date" value="${pcst.transferForm ? pcst.transferForm.screenDate : "2026-08-14"}" style="font-size:.73rem;padding:3px 6px"/>
                    </div>
                    <div>
                      <label style="font-size:.68rem;font-weight:600">Allocated Weekly T1019 Hours:</label>
                      <input type="number" step="0.5" class="nr-input" id="nr-xfer-hours" value="${pcst.transferForm ? pcst.transferForm.allocatedWeeklyHours : 32.5}" style="font-size:.73rem;padding:3px 6px"/>
                    </div>
                  </div>

                  <div>
                    <label style="font-size:.68rem;font-weight:600">Transfer Reason:</label>
                    <select class="nr-input" id="nr-xfer-reason" style="font-size:.73rem;padding:3px 6px">
                      <option value="client_choice_agency_change">Client Choice / Personal Care Agency Change</option>
                      <option value="geographic_relocation">Geographical Relocation within Wisconsin</option>
                      <option value="continuity_of_care">Care Continuity / Caregiver Retention</option>
                    </select>
                  </div>

                  <div style="padding:8px;background:#fffbeb;border:1px solid #f59e0b;border-radius:6px">
                    <label style="font-size:.71rem;display:flex;align-items:flex-start;gap:6px;font-weight:600;color:#92400e">
                      <input type="checkbox" id="nr-xfer-attestation-cb" ${pcst.transferForm && pcst.transferForm.attestationConfirmed ? "checked" : ""}/>
                      <span>Supervising RN Attestation: I attest that Patricia Nolan, RN has reviewed the member's clinical chart, confirmed clinical stability, and adopted the existing PCST screen under Wis. Admin. Code § DHS 105.17.</span>
                    </label>
                  </div>

                  <nord-button size="s" variant="primary" id="nr-execute-transfer-btn" style="margin-top:6px">
                    ${icon("sync")}&nbsp;Execute Inter-Agency Transfer via ForwardHealth Bridge
                  </nord-button>
                </div>
              </nord-card>

              <!-- Right: ForwardHealth Playwright Headless Bridge Console -->
              <nord-card padding="m">
                <div class="row between" style="margin-bottom:8px">
                  <span class="badge-ai">${icon("route")}&nbsp;ForwardHealth Portal Playwright Bridge</span>
                  <nord-badge variant="success">Bridge Active</nord-badge>
                </div>

                <div style="background:#0f172a;color:#f8fafc;padding:12px;border-radius:8px;font-family:monospace;font-size:.71rem;display:flex;flex-direction:column;gap:6px;margin-bottom:10px">
                  <div style="color:#38bdf8">&gt; [Playwright Engine] Initializing headless browser bridge to ForwardHealth Portal...</div>
                  <div style="color:#a3e635">&gt; [Auth] Authenticated as Billing Provider WI-PCA-44910 (Heritage Health Services LLC).</div>
                  <div style="color:#facc15">&gt; [Query] Searching Member MID ${pcst.transferForm ? pcst.transferForm.memberMid : "4490112940"} &bull; Screen ID ${pcst.transferForm ? pcst.transferForm.screenId : "WI-PCST-2026-B819-2940"}...</div>
                  <div style="color:#a3e635">&gt; [Found] Active PCST located: ${pcst.transferForm ? pcst.transferForm.allocatedWeeklyHours : 32.5} hrs/wk T1019 (${Math.round((pcst.transferForm ? pcst.transferForm.allocatedWeeklyHours : 32.5) * 4)} units/wk).</div>
                  <div style="color:#38bdf8">&gt; [DHS 105.17] Executed ownership transfer from ${pcst.transferForm ? pcst.transferForm.sourceProviderNumber : "WI-PCA-88201"} to WI-PCA-44910.</div>
                  <div style="color:#4ade80">&gt; [Seal] Generated EDI 278 Transfer Confirmation: FH-XFER-278-882194 &bull; SHA-256 Verified.</div>
                </div>

                <!-- Transfer Confirmation Receipt -->
                <div style="background:#ecfdf5;border:1px solid #10b981;border-radius:8px;padding:10px;display:flex;flex-direction:column;gap:4px">
                  <div class="row between">
                    <strong style="color:#065f46;font-size:.82rem">${icon("check")}&nbsp;INTER-AGENCY TRANSFER CONFIRMED</strong>
                    <nord-badge variant="success">No Re-Screen Required</nord-badge>
                  </div>
                  <div style="font-size:.73rem;color:#047857">
                    <strong>Member:</strong> ${pcst.transferForm ? pcst.transferForm.memberName : "Arthur Kowalski"} (MID ${pcst.transferForm ? pcst.transferForm.memberMid : "4490112940"})<br/>
                    <strong>Originating Agency:</strong> ${pcst.transferForm ? pcst.transferForm.sourceAgencyName : "Lakeshore Home Health LLC"} (${pcst.transferForm ? pcst.transferForm.sourceProviderNumber : "WI-PCA-88201"})<br/>
                    <strong>Adopted Hours:</strong> ${pcst.transferForm ? pcst.transferForm.allocatedWeeklyHours : 32.5} hrs/wk (${Math.round((pcst.transferForm ? pcst.transferForm.allocatedWeeklyHours : 32.5) * 4)} units/wk T1019)<br/>
                    <strong>ForwardHealth EDI 278 Reference:</strong> <code class="tnum">FH-XFER-278-882194</code>
                  </div>
                </div>
              </nord-card>
            </div>
          ` : `
            <!-- SUB-TAB 3: STATE AUDIT REGISTRY -->
            <nord-card padding="m">
              <div class="row between" style="margin-bottom:10px">
                <div>
                  <span class="badge-ai">${icon("shield")}&nbsp;Wisconsin State PCST Audit Registry &amp; Portability Ledger</span>
                  <div class="muted" style="font-size:.74rem">Immutable cryptographic registry of all active, transferred, and renewed PCST screens under Wis. Admin. Code § DHS 105.17.</div>
                </div>
                <nord-badge variant="success">ForwardHealth Synced</nord-badge>
              </div>

              <div style="overflow-x:auto">
                <table style="width:100%;border-collapse:collapse;font-size:.74rem">
                  <thead>
                    <tr style="border-bottom:2px solid var(--n-color-border,#cbd5e1);text-align:left;background:#f8fafc">
                      <th style="padding:6px 8px">State Screen ID</th>
                      <th style="padding:6px 8px">Member Name (MID)</th>
                      <th style="padding:6px 8px">Screen Type</th>
                      <th style="padding:6px 8px">Allocated T1019</th>
                      <th style="padding:6px 8px">Supervising RN / Source</th>
                      <th style="padding:6px 8px">Effective Date</th>
                      <th style="padding:6px 8px">Expiration</th>
                      <th style="padding:6px 8px">Status</th>
                      <th style="padding:6px 8px">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${(pcst.registry || []).map((rec) => `
                      <tr style="border-bottom:1px solid var(--n-color-border,#e2e8f0)">
                        <td style="padding:6px 8px"><code class="tnum" style="font-weight:700">${rec.screenId}</code></td>
                        <td style="padding:6px 8px"><strong>${rec.clientName}</strong><br/><span class="muted" style="font-size:.68rem">MID ${rec.mid}</span></td>
                        <td style="padding:6px 8px"><span class="chip">${rec.type}</span></td>
                        <td style="padding:6px 8px"><strong>${rec.allocatedHours} hrs/wk</strong><br/><span class="muted" style="font-size:.68rem">${rec.weeklyUnits} units/wk</span></td>
                        <td style="padding:6px 8px">${rec.screeningRn}</td>
                        <td style="padding:6px 8px">${rec.completionDate}</td>
                        <td style="padding:6px 8px">${rec.expirationDate}</td>
                        <td style="padding:6px 8px"><nord-badge variant="success">${rec.status}</nord-badge></td>
                        <td style="padding:6px 8px">
                          <a href="/forms/f11133_pcst.pdf" download="Wisconsin_PCST_${rec.screenId}.pdf" target="_blank" class="nr-sso-trigger-pill" style="font-size:.68rem;padding:2px 6px;background:#fff;border:1px solid #cbd5e1;text-decoration:none">
                            ${icon("doc")}&nbsp;PDF
                          </a>
                        </td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            </nord-card>
          `}

          ${renderTabScreenGallery(surfaceKey, "pcst-gateway", callbacks.onOpenMock)}
        </nord-stack>
      </div>
    `;

    wirePcstGatewayHandlers(container, tabId, callbacks, surfaceKey, selectedClient, calcHours, calcUnits, dailyMin);
    wireGalleryButtons(container, callbacks.onOpenMock);
    return;
  }

  // --------------------------------------------------------------------------
  // TAB: OFFICIAL STATE & FEDERAL FORMS MANAGEMENT SUITE (100% FILLABLE ACROFORMS)
  // --------------------------------------------------------------------------
  if (tabId === "forms-manager") {
    renderFormsManagerWorkspace(container, tabId, callbacks, surfaceKey, wrapStyle);
    return;
  }

  // --------------------------------------------------------------------------
  // TAB 3: DEDICATED INTEGRATED EHR & CRM MODULE + SAVED EHR FILE VAULT
  // --------------------------------------------------------------------------
  if (tabId === "ehr-crm") {
    const clientEntries = Object.values(s.ehrCrmRecords);
    const rec = s.ehrCrmRecords[activeEhrClientId] || clientEntries[0];

    container.innerHTML = `
      <div style="${wrapStyle}">
        <nord-stack gap="m">
          <nord-card padding="m">
            <div class="row between" style="flex-wrap:wrap;gap:10px">
              <div>
                <span class="badge-ai">${icon("heart")} Dedicated Integrated EHR &amp; CRM Module + Document Vault</span>
                <h2 style="margin:4px 0 2px;font-size:${isMobileParity ? "1.05rem" : "1.22rem"}">
                  Unified Client CRM Intake, Longitudinal Clinical EHR Chart, e-MAR &amp; Saved EHR File Vault
                </h2>
                <p class="muted" style="margin:0;font-size:.78rem">
                  Every Referral, ForwardHealth 271 response, 30-day Physician F2F, received ROI medical record, e-signed consent, and auto-filled PDF is unified in one EHR/CRM record.
                </p>
              </div>
              <div class="row" style="gap:6px;flex-wrap:wrap">
                ${clientEntries.map((c) => `
                  <nord-button size="s" variant="${c.clientId === rec.clientId ? "primary" : "default"}" data-ehr-client="${c.clientId}">
                    ${c.name} (${c.savedFiles.length} Files)
                  </nord-button>
                `).join("")}
              </div>
            </div>
          </nord-card>

          <div class="grid ${isMobileParity ? "cols-1" : "cols-2"}">
            <!-- Left: CRM Referral, Payer Eligibility, 30-Day F2F & PCW Match -->
            <nord-card padding="m">
              <div class="row between" style="margin-bottom:8px">
                <span class="badge-ai">${icon("users")} CRM Profile · Intake, Payer 271 &amp; Care Team</span>
                <nord-badge variant="success">${rec.crmStatus}</nord-badge>
              </div>
              <h3 style="margin:0 0 6px;font-size:1.05rem">${rec.name} (DOB ${rec.dob})</h3>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;font-size:.76rem;padding:10px;border-radius:6px;background:var(--n-color-background,#f4f5f7);margin-bottom:10px">
                <div><strong>ForwardHealth MID:</strong> <code class="tnum">${rec.mid}</code></div>
                <div><strong>Program / Payer:</strong> ${rec.program}</div>
                <div><strong>X12 270/271 Verified:</strong> <span class="tnum" style="color:var(--clock-ok)">${rec.payer271}</span></div>
                <div><strong>Referral Source:</strong> ${rec.referralSource}</div>
                <div><strong>Address:</strong> ${rec.address}</div>
                <div><strong>Client / Family Phone:</strong> <span class="tnum">${rec.phone}</span></div>
                <div><strong>Guardian / POA:</strong> ${rec.emergencyContact}</div>
                <div><strong>Assigned PCW:</strong> <strong>${rec.assignedPcw}</strong> (${rec.pcwPhone})</div>
                <div><strong>Ordering Physician:</strong> ${rec.physician} (${rec.pcpFax})</div>
                <div><strong>30-Day MD F2F Visit:</strong> <strong style="color:var(--rachel-ai)">${rec.f2fDate} (${rec.f2fStatus})</strong></div>
              </div>

              <strong style="font-size:.8rem;display:block;margin-bottom:4px">ICD-10-CM Clinical Diagnoses:</strong>
              <div style="display:flex;flex-direction:column;gap:4px;margin-bottom:10px">
                ${rec.diagnoses.map((d, i) => `
                  <div class="row between" style="padding:5px 8px;border:1px solid var(--n-color-border,#d5d9de);border-radius:5px;font-size:.75rem">
                    <span><strong class="tnum">${d.code}</strong> — ${d.desc}</span>
                    <nord-badge variant="${i === 0 ? "highlight" : "default"}">${i === 0 ? "Primary Dx" : "Secondary"}</nord-badge>
                  </div>
                `).join("")}
              </div>

              <strong style="font-size:.8rem;display:block;margin-bottom:4px">e-MAR Medications &amp; High-Risk Clinical Alerts:</strong>
              <div style="display:flex;flex-direction:column;gap:4px">
                ${rec.medications.map((m) => `
                  <div class="row between" style="padding:5px 8px;border:1px solid var(--n-color-border,#d5d9de);border-radius:5px;font-size:.75rem">
                    <span><strong>${m.name}</strong> · ${m.schedule}</span>
                    <nord-badge variant="${/HIGH-RISK/i.test(m.alert) ? "danger" : "success"}">${m.alert}</nord-badge>
                  </div>
                `).join("")}
              </div>
            </nord-card>

            <!-- Right: Clinical Notes, Vitals & Saved EHR Document Vault -->
            <nord-card padding="m">
              <div class="row between" style="margin-bottom:8px">
                <span class="badge-ai">${icon("shield")} Clinical EHR Narrative &amp; Saved EHR Document Vault</span>
                <nord-badge variant="highlight">${rec.savedFiles.length} Sealed Files in EHR</nord-badge>
              </div>

              <div style="padding:8px 10px;border-radius:6px;background:var(--n-color-background,#f4f5f7);font-size:.75rem;margin-bottom:10px">
                <div class="row between" style="margin-bottom:4px">
                  <strong>Latest Vitals:</strong>
                  <span class="tnum">BP ${rec.vitals.bp} · HR ${rec.vitals.hr} · SpO2 ${rec.vitals.spo2} · Wt ${rec.vitals.weight}</span>
                </div>
                <div style="margin-bottom:4px"><strong>Raw RN Bedside Note:</strong> <span class="muted">${rec.rawNurseNotes}</span></div>
                <div style="color:var(--rachel-ai)"><strong>Nurse Rachel AI Medical Necessity Summary:</strong> ${rec.aiSummarizedNarrative}</div>
              </div>

              <div class="row between" style="margin-bottom:6px">
                <strong style="font-size:.82rem">Saved EHR Document Vault (ROIs, E-Signed Consents, F2F &amp; Auto-Filled PDFs)</strong>
                <div class="row" style="gap:4px">
                  <nord-button size="s" data-ehr-open-tt="${rec.clientId}">${icon("spark")}&nbsp;Auto-Fill New PDF</nord-button>
                  <nord-button size="s" data-switch-tab="roi-sms-esign">${icon("send")}&nbsp;Request/Receive ROI</nord-button>
                </div>
              </div>

              <div style="max-height:290px;overflow-y:auto;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px">
                <table style="width:100%;border-collapse:collapse;font-size:.74rem">
                  <thead>
                    <tr style="background:var(--n-color-background,#f4f5f7);text-align:left">
                      <th style="padding:6px 8px">Document Title</th>
                      <th style="padding:6px 8px">Type</th>
                      <th style="padding:6px 8px">Source / Status</th>
                      <th style="padding:6px 8px">Ed25519 / SHA-256</th>
                      <th style="padding:6px 8px;text-align:right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rec.savedFiles.map((f) => `
                      <tr style="border-top:1px solid var(--n-color-border,#e5e8eb)">
                        <td style="padding:6px 8px"><strong>${f.name}</strong><div class="muted tnum" style="font-size:.68rem">${f.date}</div></td>
                        <td style="padding:6px 8px"><nord-badge variant="highlight">${f.type}</nord-badge></td>
                        <td style="padding:6px 8px">${f.source}<br/><nord-badge variant="success">Sealed in EHR</nord-badge></td>
                        <td class="tnum" style="padding:6px 8px;font-weight:600">${f.hash}</td>
                        <td style="padding:6px 8px;text-align:right">
                          <button
                            class="nr-sso-trigger-pill"
                            data-view-saved-pdf="${f.id}"
                            data-doc-name="${f.name}"
                            data-doc-type="${f.type}"
                            data-doc-hash="${f.hash}"
                            style="padding:4px 8px;font-size:.72rem;background:#2563eb;color:#fff;border:none;border-radius:4px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;gap:4px"
                          >
                            ${icon("eye")}&nbsp;View PDF
                          </button>
                        </td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            </nord-card>
          </div>

          ${renderTabScreenGallery(surfaceKey, "ehr-crm", callbacks.onOpenMock)}
        </nord-stack>
      </div>
    `;

    container.querySelectorAll("[data-ehr-client]").forEach((btn) => {
      btn.onclick = () => {
        activeEhrClientId = btn.getAttribute("data-ehr-client");
        renderAgencyWorkspace(container, tabId, callbacks);
      };
    });
    container.querySelectorAll("[data-view-saved-pdf]").forEach((btn) => {
      btn.onclick = () => {
        const docId = btn.getAttribute("data-view-saved-pdf");
        const docName = btn.getAttribute("data-doc-name");
        const docType = btn.getAttribute("data-doc-type");
        const docHash = btn.getAttribute("data-doc-hash");
        viewVaultPdf(docId, docName, docType, docHash);
      };
    });
    container.querySelectorAll("[data-ehr-open-tt]").forEach((btn) => {
      btn.onclick = () => {
        const cId = btn.getAttribute("data-ehr-open-tt");
        updateOSState((st) => { st.turboTaxWizard.selectedClientId = cId; });
        if (callbacks.onSwitchTab) callbacks.onSwitchTab("turbotax-pdf");
      };
    });
    container.querySelectorAll("[data-switch-tab]").forEach((btn) => {
      btn.onclick = () => callbacks.onSwitchTab && callbacks.onSwitchTab(btn.getAttribute("data-switch-tab"));
    });
    wireGalleryButtons(container, callbacks.onOpenMock);
    return;
  }

  // --------------------------------------------------------------------------
  // TAB 4: ROI, E-SIGNATURE DISPATCH/RECEIVE & SMS / PCW NOTIFICATION CENTER
  // --------------------------------------------------------------------------
  if (tabId === "roi-sms-esign") {
    const clientEntries = Object.values(s.ehrCrmRecords);
    container.innerHTML = `
      <div style="${wrapStyle}">
        <nord-stack gap="m">
          <nord-card padding="m">
            <div class="row between" style="flex-wrap:wrap;gap:10px">
              <div>
                <span class="badge-ai">${icon("send")} Medical Records ROI, E-Signature Dispatch/Receive &amp; SMS Notification Hub</span>
                <h2 style="margin:4px 0 2px;font-size:${isMobileParity ? "1.05rem" : "1.22rem"}">
                  Send &amp; Receive HIPAA ROIs / E-Signatures (Auto-Saved to EHR) · Client &amp; PCW SMS Alerts
                </h2>
                <p class="muted" style="margin:0;font-size:.78rem">
                  Send HIPAA Release of Information (F-82009), 30-day Physician F2F requests, and PA/RF packets for electronic signature; receive signed records directly into the Client EHR Vault; and dispatch SMS/push alerts to Clients and PCWs.
                </p>
              </div>
              <span class="chip success">Twilio HIPAA BAA + eFax + Ed25519 E-Sign Active</span>
            </div>
          </nord-card>

          <div class="grid ${isMobileParity ? "cols-1" : "cols-2"}">
            <!-- Left: Send & Receive ROI / E-Signature Queue (Auto-Saves to Client EHR) -->
            <nord-card padding="m">
              <div class="row between" style="margin-bottom:8px">
                <span class="badge-ai">${icon("doc")} Outbound &amp; Inbound ROI / E-Signature Tracker</span>
                <nord-badge variant="highlight">${s.roiAndESignQueue.filter((r) => r.savedToEhr).length}/${s.roiAndESignQueue.length} Saved in EHR</nord-badge>
              </div>

              <!-- Dispatch New ROI / E-Signature Form -->
              <form id="nr-send-roi-form" style="padding:10px;border:1px solid var(--n-color-border,#d5d9de);border-radius:7px;background:var(--n-color-background,#f4f5f7);margin-bottom:10px">
                <strong style="font-size:.79rem;display:block;margin-bottom:6px">Send New ROI or Clinical Form for E-Signature / Clinic Records:</strong>
                <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-bottom:6px">
                  <select id="roi-client-id" class="nr-input" style="font-size:.75rem">
                    ${clientEntries.map((c) => `<option value="${c.clientId}">${c.name}</option>`).join("")}
                  </select>
                  <select id="roi-doc-type" class="nr-input" style="font-size:.75rem">
                    <option value="HIPAA ROI (DHS F-82009) — Medical Records Request">HIPAA ROI (DHS F-82009) — Medical Records</option>
                    <option value="30-Day Physician Face-to-Face (F2F) Encounter Attestation">30-Day Physician F2F Attestation</option>
                    <option value="ForwardHealth PA/RF F-11018 Member Signature">PA/RF F-11018 Member E-Signature</option>
                    <option value="CMS-485 Home Health Plan of Care Physician Cosign">CMS-485 Physician E-Signature</option>
                    <option value="DHS F-11049 Client Rights & EVV Consent">DHS F-11049 Client Rights E-Sign</option>
                  </select>
                </div>
                <div class="row" style="gap:6px">
                  <input id="roi-recipient" class="nr-input" placeholder="Recipient (e.g., Aurora Medical Records / Client Portal / Dr. Chen)" value="Client Portal + Ordering MD eFax" style="font-size:.75rem" required />
                  <nord-button type="submit" size="s" variant="primary">${icon("send")}&nbsp;Send for E-Sig</nord-button>
                </div>
              </form>

              <div style="display:flex;flex-direction:column;gap:8px;max-height:340px;overflow-y:auto">
                ${s.roiAndESignQueue.map((item) => `
                  <div style="padding:9px;border:1px solid var(--n-color-border,#d5d9de);border-radius:7px;font-size:.75rem;background:var(--n-color-surface,#fff)">
                    <div class="row between">
                      <strong>${item.clientName} — ${item.docType}</strong>
                      <span class="chip ${item.savedToEhr ? "success" : "warn"}">${item.status}</span>
                    </div>
                    <div class="muted" style="margin:3px 0">
                      <strong>Recipient:</strong> ${item.recipient} · <strong>Channel:</strong> ${item.channel} · <span class="tnum">${item.sentAt}</span>
                    </div>
                    <div class="row between" style="margin-top:6px">
                      <span class="tnum" style="font-size:.7rem;color:${item.savedToEhr ? "var(--clock-ok)" : "var(--n-color-text-weaker)"}">
                        ${item.savedToEhr ? `✓ Automatically Saved in ${item.clientName}'s EHR Vault (${item.hash})` : "Awaiting e-signature / clinic return fax"}
                      </span>
                      ${!item.savedToEhr ? `
                        <nord-button size="s" variant="primary" data-receive-roi="${item.id}">
                          ${icon("check")}&nbsp;Receive Signed &amp; Save to EHR
                        </nord-button>
                      ` : `
                        <nord-button size="s" data-view-client-ehr="${item.clientId}">View in EHR</nord-button>
                      `}
                    </div>
                  </div>
                `).join("")}
              </div>
            </nord-card>

            <!-- Right: Client & PCW SMS + Push Notification Dispatcher -->
            <nord-card padding="m">
              <div class="row between" style="margin-bottom:8px">
                <span class="badge-ai">${icon("bell")} SMS &amp; App Push Notifications (To Client/Family &amp; PCW)</span>
                <nord-badge variant="success">${s.smsAndNotificationsLog.length} Dispatched</nord-badge>
              </div>

              <form id="nr-send-sms-form" style="padding:10px;border:1px solid var(--n-color-border,#d5d9de);border-radius:7px;background:var(--n-color-background,#f4f5f7);margin-bottom:10px">
                <strong style="font-size:.79rem;display:block;margin-bottom:6px">Dispatch Instant SMS &amp; App Push Notification:</strong>
                <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-bottom:6px">
                  <select id="sms-target-role" class="nr-input" style="font-size:.75rem">
                    <option value="Both Client & Assigned PCW">Send to: Both Client &amp; Assigned PCW</option>
                    <option value="Client / Family (Arthur & Sophia Kowalski)">Send to: Client / Family (+1-414-555-0192)</option>
                    <option value="PCW (Dana Whitfield, PCW)">Send to: Assigned PCW (+1-414-555-0148)</option>
                  </select>
                  <select id="sms-template" class="nr-input" style="font-size:.75rem">
                    <option value="PA Approved & Care Schedule Active">Template: Prior Auth Approved &amp; Schedule Active</option>
                    <option value="ROI / Consent E-Signature Requested">Template: Please E-Sign ROI / Care Plan in App</option>
                    <option value="30-Day Physician F2F Reminder">Template: 30-Day MD Face-to-Face Appointment Reminder</option>
                    <option value="60-Day RN Supervisory Visit Confirmed">Template: 60-Day RN Visit Today at 2:00 PM</option>
                  </select>
                </div>
                <div class="row" style="gap:6px">
                  <input id="sms-message" class="nr-input" value="Good news! ForwardHealth Prior Authorization is APPROVED for 40 hrs/wk (160 T1019 units). Your updated Care Plan and schedule are live in the Nurse Rachel app." style="font-size:.75rem" required />
                  <nord-button type="submit" size="s" variant="primary">${icon("send")}&nbsp;Send SMS + Push</nord-button>
                </div>
              </form>

              <div style="display:flex;flex-direction:column;gap:7px;max-height:340px;overflow-y:auto">
                ${s.smsAndNotificationsLog.map((log) => `
                  <div style="padding:8px 10px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px;font-size:.74rem;background:var(--n-color-surface,#fff)">
                    <div class="row between">
                      <strong>To: ${log.recipient}</strong>
                      <div class="row" style="gap:4px">
                        <span class="chip info">${log.trigger}</span>
                        <span class="chip success">${log.status}</span>
                      </div>
                    </div>
                    <div style="margin:4px 0;line-height:1.35">${log.message}</div>
                    <div class="muted tnum" style="font-size:.68rem">Dispatched at ${log.time} · Synced to Client &amp; PCW Mobile Portals</div>
                  </div>
                `).join("")}
              </div>
            </nord-card>
          </div>

          ${renderTabScreenGallery(surfaceKey, "roi-sms-esign", callbacks.onOpenMock)}
        </nord-stack>
      </div>
    `;

    wireRoiAndSmsHandlers(container, tabId, callbacks);
    wireGalleryButtons(container, callbacks.onOpenMock);
    return;
  }

  // --------------------------------------------------------------------------
  // TAB 5: PROPRIETARY HERMES-HIPAA HARNESS & WISCONSIN DHS / FORWARDHEALTH RAG
  // & STATE DQA SURVEYOR ANNUAL AUDIT BINDER EXPORTER (WIS. ADMIN. CODE § DHS 105.17)
  // --------------------------------------------------------------------------
  if (tabId === "hermes-rag") {
    const govView = s.dqaSurveyState?.governanceView || "dqa-binder";
    const dqa = s.dqaSurveyState || {
      binderParts: [],
      mockDeficiencies: [],
      exportedPackets: [],
      complianceScore: "100%",
      statutoryFindings: "ZERO DEFICIENCIES",
    };

    container.innerHTML = `
      <div style="${wrapStyle}">
        <nord-stack gap="m">
          <!-- Sub-Tab Navigation: Hermes RAG vs DQA Surveyor Binder -->
          <div class="row between" style="flex-wrap:wrap;gap:8px">
            <div class="row" style="gap:6px">
              <button type="button" class="nr-gov-subview-btn" data-gov-view="dqa-binder"
                      style="font:inherit;font-size:.78rem;font-weight:700;padding:6px 14px;border-radius:999px;cursor:pointer;
                             border:1px solid ${govView === "dqa-binder" ? "var(--nord10,#5e81ac)" : "var(--nord4,#d8dee9)"};
                             background:${govView === "dqa-binder" ? "var(--rachel-ai-bg)" : "#fff"};
                             color:${govView === "dqa-binder" ? "var(--rachel-ai)" : "var(--nord3,#4c566a)"}">
                ${icon("shield")}&nbsp;State DQA Annual Survey Binder (§ DHS 105.17)
              </button>
              <button type="button" class="nr-gov-subview-btn" data-gov-view="rag"
                      style="font:inherit;font-size:.78rem;font-weight:700;padding:6px 14px;border-radius:999px;cursor:pointer;
                             border:1px solid ${govView === "rag" ? "var(--nord10,#5e81ac)" : "var(--nord4,#d8dee9)"};
                             background:${govView === "rag" ? "var(--rachel-ai-bg)" : "#fff"};
                             color:${govView === "rag" ? "var(--rachel-ai)" : "var(--nord3,#4c566a)"}">
                ${icon("cpu")}&nbsp;Hermes-HIPAA Harness &amp; DHS RAG
              </button>
            </div>
            <div class="row" style="gap:6px">
              <nord-badge variant="success">${dqa.complianceScore} Compliant</nord-badge>
              <nord-badge variant="highlight">Wis. DHS 105.17</nord-badge>
            </div>
          </div>

          ${govView === "dqa-binder" ? `
            <!-- Track 3: Wisconsin DQA Surveyor Annual Audit Binder Exporter (§ DHS 105.17) -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="flex-wrap:wrap;gap:10px;margin-bottom:8px">
                <div>
                  <span class="badge-ai">${icon("shield")} Wisconsin DHS Division of Quality Assurance (DQA) · Bureau of Health Services</span>
                  <h2 style="margin:4px 0 2px;font-size:1.22rem;color:var(--nord0,#2e3440)">
                    Annual Survey &amp; Statutory Audit Packet Exporter (Wis. Admin. Code § DHS 105.17)
                  </h2>
                  <p class="muted" style="margin:0;font-size:.78rem">
                    Surveyor: <strong>${dqa.inspectorName}</strong> · Review Scope: <strong>${dqa.surveyPeriod}</strong>
                  </p>
                </div>
                <div class="row" style="gap:8px;flex-wrap:wrap">
                  <nord-button variant="primary" id="btn-export-dqa-binder">
                    ${icon("download")}&nbsp;Export Complete DQA Surveyor Binder (ZIP / PDF)
                  </nord-button>
                  <nord-button variant="plain" id="btn-run-mock-dqa">
                    ${icon("check")}&nbsp;Run Pre-Survey Mock DQA Sweep
                  </nord-button>
                </div>
              </div>

              <!-- Statutory Audit Status Summary Grid -->
              <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(190px, 1fr));gap:10px;padding:10px;background:var(--nord6,#eceff4);border-radius:6px;border:1px solid var(--nord5,#e5e9f0);font-size:.75rem;margin-top:10px">
                <div>
                  <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Survey Compliance</span>
                  <div style="font-weight:700;color:var(--nord14,#a3be8c);font-size:.9rem">${dqa.complianceScore} (100% Pass)</div>
                </div>
                <div>
                  <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Statutory Citations</span>
                  <div style="font-weight:700;color:var(--nord10,#5e81ac);font-size:.9rem">${dqa.statutoryFindings}</div>
                </div>
                <div>
                  <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Census Records Verified</span>
                  <div class="tnum" style="font-weight:700;font-size:.9rem">142 Members · 640 Shifts</div>
                </div>
                <div>
                  <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Cryptographic Seal</span>
                  <div class="tnum" style="font-weight:700;font-size:.76rem"><code>${dqa.ed25519AuditSeal}</code></div>
                </div>
              </div>
            </nord-card>

            <!-- 4-Part Statutory Audit Binder Checklist Cards -->
            <div class="grid ${isMobileParity ? "cols-1" : "cols-2"}" style="gap:12px">
              ${dqa.binderParts.map((pt, idx) => `
                <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
                  <div class="row between" style="margin-bottom:6px">
                    <div>
                      <strong style="color:var(--rachel-ai);font-size:.72rem;text-transform:uppercase">${pt.part}</strong>
                      <h3 style="margin:2px 0 0;font-size:.95rem;color:var(--nord0,#2e3440)">${pt.title}</h3>
                    </div>
                    <nord-badge variant="success">${pt.status}</nord-badge>
                  </div>
                  <div class="muted" style="font-size:.72rem;margin-bottom:6px">Citation: <strong>${pt.citation}</strong> · ${pt.itemsCount} Verified Items</div>
                  <p style="font-size:.75rem;line-height:1.4;color:#374151;margin:0 0 8px">${pt.summary}</p>
                  <div style="background:var(--nord6,#eceff4);padding:6px 8px;border-radius:4px;font-size:.70rem;margin-bottom:8px">
                    <strong>Included PDF Attachments:</strong>
                    <div class="row" style="gap:4px;flex-wrap:wrap;margin-top:3px">
                      ${pt.includedDocs.map((doc) => `<code class="chip" style="background:#fff;border:1px solid #d5d9de">${doc}</code>`).join("")}
                    </div>
                  </div>
                  <nord-button size="s" variant="plain" data-download-section="${idx}" expand>
                    ${icon("download")}&nbsp;Download ${pt.part} Section Binder
                  </nord-button>
                </nord-card>
              `).join("")}
            </div>

            <!-- Pre-Survey Mock DQA Deficiency Sweep Grid -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:8px">
                <span class="badge-ai">${icon("check")} Pre-Survey Mock DQA Deficiency Sweep (Wis. Admin. Code § DHS 105.17)</span>
                <nord-badge variant="success">All 4 Standard Citations Passed</nord-badge>
              </div>
              <div style="overflow-x:auto">
                <table style="width:100%;border-collapse:collapse;font-size:.74rem">
                  <thead>
                    <tr style="background:var(--nord6,#eceff4);text-align:left">
                      <th style="padding:6px 8px">Wisconsin Rule / Statute</th>
                      <th style="padding:6px 8px">Regulatory Requirement</th>
                      <th style="padding:6px 8px">Audit Findings &amp; Proof</th>
                      <th style="padding:6px 8px;text-align:right">Verdict</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${dqa.mockDeficiencies.map((md) => `
                      <tr style="border-top:1px solid var(--nord5,#e5e9f0)">
                        <td class="tnum" style="padding:6px 8px;font-weight:700;color:var(--nord10,#5e81ac)">${md.rule}</td>
                        <td style="padding:6px 8px">${md.description}</td>
                        <td style="padding:6px 8px;color:#374151">${md.findings}</td>
                        <td style="padding:6px 8px;text-align:right"><nord-badge variant="success">${md.status}</nord-badge></td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            </nord-card>

            <!-- Exported Surveyor Packets Ledger -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:8px">
                <span class="badge-ai">${icon("package")} Exported Surveyor Audit Binders Vault</span>
                <nord-badge variant="highlight">${dqa.exportedPackets.length} Sealed</nord-badge>
              </div>
              ${dqa.exportedPackets.map((pkt) => `
                <div style="padding:8px 10px;border-radius:6px;border:1px solid var(--nord4,#d8dee9);background:var(--nord6,#eceff4);display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:.75rem">
                  <div>
                    <strong style="color:var(--nord0,#2e3440)">${pkt.name}</strong>
                    <div class="muted">${pkt.size} · Generated: ${pkt.generatedAt} · Hash: <code>${pkt.sealedHash}</code></div>
                  </div>
                  <nord-button size="s" variant="primary" data-download-pkt="${pkt.id}">
                    ${icon("download")}&nbsp;Download ZIP
                  </nord-button>
                </div>
              `).join("")}
            </nord-card>
          ` : `
            <!-- Standard Hermes-HIPAA Harness & RAG Chat Columns -->
            <div class="grid ${isMobileParity ? "cols-1" : "cols-2"}">
              <!-- Left: Proprietary Hermes-HIPAA Agent Harness -->
              <nord-card padding="m">
                <div class="row between" style="margin-bottom:8px">
                  <span class="badge-ai">${icon("cpu")} Proprietary Hermes-HIPAA Agent Harness</span>
                  <nord-badge variant="success">AIS ${s.aisScore.toFixed(2)} · ${s.aisZone}</nord-badge>
                </div>
                <h3 style="margin:0 0 4px;font-size:1.05rem">Forked from Hermes · Hardened for HIPAA &amp; WI Healthcare</h3>
                <p class="muted" style="margin:0 0 10px;font-size:.78rem">
                  Runtime: <code class="tnum">${s.hermes.forkVersion}</code> · Confinement Gate: <code class="tnum">&lt;${s.jevLatencyMs}ms</code> · Vault: <code class="tnum">${s.hermes.vaultCipher}</code>
                </p>

                <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:10px;font-size:.75rem">
                  <div style="padding:8px;border-radius:6px;background:var(--n-color-background,#f4f5f7)">
                    <strong>PHI HMAC De-Identifier</strong>
                    <div class="tnum" style="color:var(--clock-ok);font-weight:700">${s.phiTokensScrubbed} PHI tokens scrubbed</div>
                    <div class="muted">45 CFR §164.514 Safe Harbor before LLM call</div>
                  </div>
                  <div style="padding:8px;border-radius:6px;background:var(--n-color-background,#f4f5f7)">
                    <strong>BAA Cloud Enclave Lock</strong>
                    <div class="tnum" style="font-weight:700">mTLS 1.3 Pinning Active</div>
                    <div class="muted">${s.hermes.baaEndpoint}</div>
                  </div>
                </div>

                <strong style="font-size:.78rem;display:block;margin-bottom:6px">Test Closed-Loop PreToolUse Confinement Gate:</strong>
                <div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:12px">
                  <nord-button size="s" variant="primary" data-test-policy="permit-271">Run Permitted Tool: Verify 270/271</nord-button>
                  <nord-button size="s" data-test-policy="deny-rx">Deny write_prescription (OPA)</nord-button>
                  <nord-button size="s" data-test-policy="restore-ais">RN Supervisor Cosign (Restore AIS 0.98)</nord-button>
                </div>

                <strong style="font-size:.78rem;display:block;margin-bottom:6px">Signed Behavioral Commitment Chain (BCC) Receipts:</strong>
                <div style="max-height:230px;overflow:auto;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px">
                  <table style="width:100%;border-collapse:collapse;font-size:.74rem">
                    <thead>
                      <tr style="background:var(--n-color-background,#f4f5f7);text-align:left">
                        <th style="padding:6px 8px">Receipt</th><th style="padding:6px 8px">Surface</th><th style="padding:6px 8px">Tool</th><th style="padding:6px 8px">Verdict</th><th style="padding:6px 8px">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${s.hermes.receipts.slice(0, 8).map((r) => `
                        <tr style="border-top:1px solid var(--n-color-border,#e5e8eb)">
                          <td class="tnum" style="padding:6px 8px;font-weight:600">${r.id}</td>
                          <td style="padding:6px 8px">${r.app}</td>
                          <td class="tnum" style="padding:6px 8px">${r.tool}</td>
                          <td style="padding:6px 8px"><nord-badge variant="${r.status === "PERMITTED" ? "success" : "danger"}">${r.status}</nord-badge></td>
                          <td style="padding:6px 8px">${r.detail}</td>
                        </tr>
                      `).join("")}
                    </tbody>
                  </table>
                </div>
              </nord-card>

              <!-- Right: Nurse Rachel AI — Wisconsin DHS & ForwardHealth RAG Chat -->
              <nord-card padding="m">
                <div class="row between" style="margin-bottom:8px">
                  <span class="badge-ai">${icon("book")} Nurse Rachel AI · Wisconsin DHS &amp; ForwardHealth RAG</span>
                  <nord-badge variant="highlight">6 Statutory Corpora Indexed</nord-badge>
                </div>
                <h3 style="margin:0 0 4px;font-size:1.05rem">Ask Nurse Rachel About DHS Legislation, Statutes &amp; ForwardHealth</h3>
                <p class="muted" style="margin:0 0 8px;font-size:.78rem">
                  Grounded in Wis. Admin. Code §§ DHS 105.17, 107.112, 103 (MAPP), Cures Act § 12006, ACA § 6407 (30-Day F2F), and ForwardHealth Handbooks.
                </p>

                <div class="row" style="flex-wrap:wrap;gap:5px;margin-bottom:8px">
                  <button type="button" class="nr-sso-trigger-pill" data-rag-q="What are the 60-day RN supervision and PCW competency rules under Wis. Admin. Code § DHS 105.17?">§ DHS 105.17 (60-Day RN &amp; PCW)</button>
                  <button type="button" class="nr-sso-trigger-pill" data-rag-q="How does DHS 107.112(4) handle hospital admissions and Prior Authorization PA-RF F-11018?">§ DHS 107.112 (Hospital Hold &amp; PA)</button>
                  <button type="button" class="nr-sso-trigger-pill" data-rag-q="How are 15-minute T1019 units calculated on ForwardHealth PCST Form F-11133 under the 8-minute rule?">PCST F-11133 &amp; 8-Min Rule</button>
                  <button type="button" class="nr-sso-trigger-pill" data-rag-q="What are the 6 required EVV elements under Cures Act § 12006 and Sandata Alt-EVV v3.4?">Cures Act EVV &amp; Sandata</button>
                </div>

                <div id="nr-rag-log" style="height:230px;overflow-y:auto;padding:10px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px;background:var(--n-color-background,#f4f5f7);display:flex;flex-direction:column;gap:8px">
                  ${s.ragChat.map((m) => `
                    <div style="padding:8px 10px;border-radius:7px;background:${m.role === "user" ? "var(--rachel-ai-bg)" : "var(--n-color-surface,#fff)"};border:1px solid var(--n-color-border,#d5d9de);font-size:.78rem">
                      <div class="row between" style="margin-bottom:3px">
                        <strong>${m.role === "user" ? user.name : "Nurse Rachel AI (Regulatory RAG)"}</strong>
                        <span class="muted tnum" style="font-size:.68rem">${m.time}</span>
                      </div>
                      <div style="white-space:pre-line;line-height:1.4">${m.text}</div>
                      ${m.citations ? `<div class="row" style="flex-wrap:wrap;gap:4px;margin-top:6px">${m.citations.map((c) => `<span class="chip info">${c}</span>`).join("")}</div>` : ""}
                    </div>
                  `).join("")}
                </div>

                <form id="nr-rag-form" class="row" style="gap:6px;margin-top:8px">
                  <input class="nr-input" id="nr-rag-input" placeholder="Ask about DHS 105.17, DHS 107.112, ForwardHealth PA-RF, MAPP, or Sandata EVV..." required />
                  <nord-button type="submit" variant="primary">${icon("send")}&nbsp;Ask RAG</nord-button>
                </form>
              </nord-card>
            </div>
          `}

          ${renderTabScreenGallery(surfaceKey, "hermes-rag", callbacks.onOpenMock)}
        </nord-stack>
      </div>
    `;

    wireHermesAndRagHandlers(container, tabId, callbacks);
    wireGalleryButtons(container, callbacks.onOpenMock);
    return;
  }

  // --------------------------------------------------------------------------
  // TAB 6 & TAB 7: LTC BILLING / SANDATA EVV & HR / SECURITY
  // --------------------------------------------------------------------------
  const tabMeta = APPS[surfaceKey].navBarSpec.tabs.find((t) => t.id === tabId) || APPS.agency.navBarSpec.tabs[0];
  container.innerHTML = `
    <div style="${wrapStyle}">
      <nord-stack gap="m">
        <nord-card padding="m">
          <div class="row between" style="flex-wrap:wrap;gap:10px">
            <div>
              <span class="badge-ai">${icon(tabMeta.icon)} ${isMobileParity ? "Agency Mobile Parity" : "Agency Cloud OS"} · ${tabMeta.label}</span>
              <h2 style="margin:4px 0 2px;font-size:1.2rem">${tabMeta.label}</h2>
              <p class="muted" style="margin:0;font-size:.8rem">${tabMeta.desc}</p>
            </div>
            <div class="row" style="gap:6px">
              <nord-button size="s" id="nr-tab-sso">${icon("google")}&nbsp;${user.name.split(",")[0]} (SSO Verified)</nord-button>
            </div>
          </div>
        </nord-card>

        ${renderAgencyTabInteractiveSummary(tabId, s)}
        ${renderTabScreenGallery(surfaceKey, tabId, callbacks.onOpenMock)}
      </nord-stack>
    </div>
  `;
  container.querySelector("#nr-tab-sso").onclick = () =>
    openAppSSOModal(surfaceKey, () => renderAgencyWorkspace(container, tabId, callbacks));
  wireGalleryButtons(container, callbacks.onOpenMock);
}

function wireKanbanAndHubHandlers(container, tabId, callbacks, surfaceKey) {
  const ssoBtn = container.querySelector("#nr-open-agency-sso");
  if (ssoBtn) ssoBtn.onclick = () => openAppSSOModal(surfaceKey, () => renderAgencyWorkspace(container, tabId, callbacks));

  const newRefBtn = container.querySelector("#nr-toggle-new-referral");
  const newRefForm = container.querySelector("#nr-new-referral-form");
  if (newRefBtn && newRefForm) {
    newRefBtn.onclick = () => { newRefForm.hidden = !newRefForm.hidden; };
    newRefForm.onsubmit = (e) => {
      e.preventDefault();
      const name = container.querySelector("#ref-client-name").value.trim();
      const mid = container.querySelector("#ref-mid").value.trim();
      const source = container.querySelector("#ref-source").value.trim();
      const pcp = container.querySelector("#ref-pcp").value.trim();
      const dx = container.querySelector("#ref-dx").value.trim();
      if (!name) return;
      const newClientId = "c-" + name.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8);
      const today = new Date().toISOString().slice(0, 10);

      updateOSState((st) => {
        st.intakeKanban.unshift({
          id: "kb-" + Date.now().toString().slice(-4),
          clientId: newClientId,
          name,
          medicaidId: mid,
          stage: "referral",
          referralSource: source,
          referralDate: today,
          insurance271Status: "271 Verified: Title XIX Active ($0 Copay)",
          initialAssessmentDate: "Initial RN PCST F-11133 Scheduled",
          f2fStatus: `Pending (<30d window with ${pcp})`,
          roiStatus: `HIPAA ROI queued for ${pcp}`,
          paNumber: "Pending PA/RF",
          weeklyHours: 0,
          weeklyUnits: 0,
          assignedRn: "Patricia Nolan, RN",
          assignedPcw: "Pending Match",
        });
        st.ehrCrmRecords[newClientId] = {
          clientId: newClientId,
          name,
          dob: "1951-06-18",
          mid,
          program: "Title XIX Fee-for-Service (T1019)",
          payer271: `${today} (Active · $0 Copay)`,
          address: "Milwaukee County, WI",
          phone: "+1 (414) 555-0199",
          emergencyContact: "Self / Family Portal",
          physician: pcp,
          pcpFax: "(414) 555-0177",
          f2fDate: "Scheduled within 30 days",
          f2fStatus: "Pending Physician Encounter (ACA § 6407)",
          assignedRn: "Patricia Nolan, RN, BSN",
          assignedPcw: "Dana Whitfield, PCW",
          pcwPhone: "+1 (414) 555-0148",
          crmStatus: "New Referral · 271 Verified",
          referralSource: source,
          diagnoses: [{ code: dx.split(" ")[0] || "G20.A1", desc: dx }],
          medications: [{ name: "Pending RN Med Reconciliation", schedule: "Daily", alert: "Capture at Initial Assessment" }],
          vitals: { bp: "Pending", hr: "--", spo2: "--", weight: "--", temp: "--" },
          rawNurseNotes: `New referral for ${name} from ${source}. Primary Dx: ${dx}. Ordering MD: ${pcp}.`,
          aiSummarizedNarrative: `Initial Medical Necessity Draft (${name}, MID ${mid}): Referred via ${source} for personal care worker (T1019) services under ${pcp}.`,
          savedFiles: [
            {
              id: "ef-" + Date.now().toString().slice(-4),
              name: `Referral Packet & X12 271 Eligibility (${source})`,
              type: "Referral / 271",
              date: today,
              source: source,
              hash: "0x7c12…9a04",
            },
          ],
        };
      }, {
        app: "Agency OS",
        tool: "create_referral_and_verify_271",
        status: "PERMITTED",
        detail: `Created referral & integrated EHR/CRM chart for ${name} (MID ${mid}); verified X12 271 Title XIX.`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  }

  // Kanban Advance Stage button
  container.querySelectorAll("[data-kanban-advance]").forEach((btn) => {
    btn.onclick = () => {
      const kbId = btn.getAttribute("data-kanban-advance");
      const stageOrder = KANBAN_STAGES.map((s) => s.id);
      const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const today = new Date().toISOString().slice(0, 10);

      updateOSState((st) => {
        const card = st.intakeKanban.find((c) => c.id === kbId);
        if (!card) return;
        const currIdx = stageOrder.indexOf(card.stage);
        if (currIdx < 0 || currIdx >= stageOrder.length - 1) return;
        const nextStage = stageOrder[currIdx + 1];
        card.stage = nextStage;

        if (nextStage === "insurance_271") {
          card.insuranceStatus = "X12 271 Verified: Title XIX Active ($0 Copay)";
          card.nextAction = "Complete Initial RN Bedside PCST F-11133";
        } else if (nextStage === "initial_rn") {
          card.rnAssessment = `PCST F-11133 Completed (${today})`;
          card.nextAction = "Verify 30-Day Physician F2F & Receive Signed ROI into EHR";
        } else if (nextStage === "f2f_roi") {
          card.f2fStatus = `Verified (<30d ACA § 6407 window)`;
          card.roiStatus = "Signed ROI & MD H&P Saved to EHR";
          card.nextAction = "Auto-Fill PA/RF F-11018 & CMS-485 in TurboTax Wizard";
        } else if (nextStage === "pa_compile") {
          card.paNumber = "PA-2026-884920 (Submitted EDI 278)";
          card.hoursAuthorized = "36.0 hrs/wk (144 u) Requested";
          card.nextAction = "Await ForwardHealth PA Approval & Auto-Notify Client/PCW";
        } else if (nextStage === "pa_approved") {
          card.paNumber = "PA-2026-884920 (APPROVED)";
          card.hoursAuthorized = "36.0 hrs/wk (144 u/wk)";
          card.nextAction = "Active EVV Shifts & 60-Day RN Cycle Running";
          // Automatically save Approved PA into Client EHR Vault & send SMS to Client and PCW
          const ehr = st.ehrCrmRecords[card.clientId] || st.ehrCrmRecords["c-arthur"];
          if (ehr) {
            ehr.crmStatus = `Active Census · ${card.paNumber}`;
            ehr.savedFiles.unshift({
              id: "ef-pa-" + Date.now().toString().slice(-4),
              title: `ForwardHealth Approved Prior Auth (${card.paNumber}) & CMS-485`,
              type: "PA Approval",
              date: today,
              source: "ForwardHealth Portal + Nurse Rachel Auto-Fill",
              status: "Saved in EHR",
              hash: "0x99e4…c312",
            });
          }
          const smsMsg = `ForwardHealth Prior Auth ${card.paNumber} APPROVED for ${card.client} (${card.hoursAuthorized}). Care Plan & EVV schedule are now active.`;
          st.smsAndNotificationsLog.unshift({
            id: "sms-" + Date.now().toString().slice(-4),
            time: nowTime,
            to: `Client (${card.client}) & Assigned PCW (${card.assignedPcw})`,
            channel: "SMS + App Push",
            status: "Delivered (Twilio BAA)",
            message: smsMsg,
          });
          st.clientPortal.notifications.unshift({
            id: "n-pa-" + Date.now().toString().slice(-4),
            type: "pa",
            time: `Just now (${nowTime})`,
            title: `Prior Authorization Approved (${card.hoursAuthorized})`,
            detail: smsMsg,
            urgent: false,
          });
          st.pcwPortal.shiftMessages.unshift({
            id: "m-pa-" + Date.now().toString().slice(-4),
            from: "Agency Cloud OS (PA Approved)",
            role: "sms",
            time: nowTime,
            text: smsMsg,
          });
        }
      }, {
        app: "Agency OS",
        tool: "advance_referral_kanban_stage",
        status: "PERMITTED",
        detail: `Advanced referral card ${kbId} to next stage; synced EHR vault & SMS notifications.`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  });

  container.querySelectorAll("[data-kanban-notify]").forEach((btn) => {
    btn.onclick = () => {
      const kbId = btn.getAttribute("data-kanban-notify");
      const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      updateOSState((st) => {
        const card = st.intakeKanban.find((c) => c.id === kbId);
        if (!card) return;
        st.smsAndNotificationsLog.unshift({
          id: "sms-" + Date.now().toString().slice(-4),
          time: nowTime,
          to: `Client (${card.client}) & PCW (${card.assignedPcw})`,
          channel: "SMS + Push",
          status: "Delivered",
          message: `Reminder: ${card.client}'s Prior Auth (${card.paNumber}, ${card.hoursAuthorized}) is active. Next RN visit & PCW shift confirmed.`,
        });
      }, {
        app: "Agency OS",
        tool: "send_client_pcw_sms",
        status: "PERMITTED",
        detail: `Dispatched HIPAA SMS & App Push notification to Client and PCW for ${kbId}.`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  });

  container.querySelectorAll("[data-kanban-ehr]").forEach((btn) => {
    btn.onclick = () => {
      activeEhrClientId = btn.getAttribute("data-kanban-ehr");
      if (callbacks.onSwitchTab) callbacks.onSwitchTab("ehr-crm");
    };
  });

  container.querySelectorAll("[data-kanban-pdf]").forEach((btn) => {
    btn.onclick = () => {
      const cId = btn.getAttribute("data-kanban-pdf");
      updateOSState((st) => { st.turboTaxWizard.selectedClientId = cId; });
      if (callbacks.onSwitchTab) callbacks.onSwitchTab("turbotax-pdf");
    };
  });

  container.querySelectorAll("[data-kanban-esign]").forEach((btn) => {
    btn.onclick = () => {
      const cId = btn.getAttribute("data-kanban-esign");
      updateOSState((st) => { st.turboTaxWizard.selectedClientId = cId; });
      activePdfTemplateId = "PA/RF F-11018";
      if (callbacks.onSwitchTab) callbacks.onSwitchTab("turbotax-pdf");
    };
  });

  container.querySelectorAll("[data-switch-tab]").forEach((btn) => {
    btn.onclick = () => callbacks.onSwitchTab && callbacks.onSwitchTab(btn.getAttribute("data-switch-tab"));
  });
}

function wireTurboTaxAndPdfHandlers(container, tabId, callbacks, surfaceKey, selectedClient, maxHours, maxUnits) {
  // Mode switcher handler (Mode A: Quick Entry vs Mode B: Guided Questionnaire)
  container.querySelectorAll("[data-tt-set-mode]").forEach((btn) => {
    btn.onclick = () => {
      const mode = btn.getAttribute("data-tt-set-mode");
      updateOSState((st) => { st.turboTaxWizard.fillMode = mode; });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  });

  // Guided questionnaire step navigation
  container.querySelectorAll("[data-tt-go-step]").forEach((btn) => {
    btn.onclick = () => {
      const step = parseInt(btn.getAttribute("data-tt-go-step"), 10);
      updateOSState((st) => { st.turboTaxWizard.currentWizardStep = step; });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  });

  // Mode A: 1-Click Autofill from EHR/CRM button
  const quickAutofillBtn = container.querySelector("#nr-tt-quick-autofill-btn");
  if (quickAutofillBtn) {
    quickAutofillBtn.onclick = () => {
      updateOSState((st) => {
        const c = st.ehrCrmRecords[selectedClient.clientId] || selectedClient;
        if (!st.turboTaxWizard.quickFormFields) st.turboTaxWizard.quickFormFields = {};
        st.turboTaxWizard.quickFormFields = {
          billingProvider: "Heritage Health Services LLC",
          providerNumber: "WI-PCA-44910",
          processType: "121",
          taxonomy: "251E00000X",
          prescribingMd: c.physician,
          prescribingNpi: "1487293012",
          f2fDate: c.f2fDate,
          primaryIcd: (c.diagnoses && c.diagnoses[0]?.code) || "G20.A1",
          secondaryIcd: (c.diagnoses && c.diagnoses[1]?.code) || "I10",
          requestedStartDate: "2026-11-01",
          t1019WeeklyHours: maxHours,
          t1019WeeklyUnits: maxUnits,
        };
      }, {
        app: "Agency OS",
        tool: "quick_autofill_from_ehr",
        status: "PERMITTED",
        detail: `Autofilled prior auth workstation from ${selectedClient.name}'s integrated EHR chart.`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  }

  // Bind Quick inputs to state
  const bindQuickInput = (selector, key) => {
    const el = container.querySelector(selector);
    if (el) {
      el.oninput = () => {
        updateOSState((st) => {
          if (!st.turboTaxWizard.quickFormFields) st.turboTaxWizard.quickFormFields = {};
          st.turboTaxWizard.quickFormFields[key] = el.value;
        });
      };
    }
  };
  bindQuickInput("#nr-quick-provider-name", "billingProvider");
  bindQuickInput("#nr-quick-provider-no", "providerNumber");
  bindQuickInput("#nr-quick-process-type", "processType");
  bindQuickInput("#nr-quick-taxonomy", "taxonomy");
  bindQuickInput("#nr-quick-prescribing-md", "prescribingMd");
  bindQuickInput("#nr-quick-prescribing-npi", "prescribingNpi");
  bindQuickInput("#nr-quick-primary-icd", "primaryIcd");
  bindQuickInput("#nr-quick-secondary-icd", "secondaryIcd");
  bindQuickInput("#nr-quick-f2f-date", "f2fDate");
  bindQuickInput("#nr-quick-start-date", "requestedStartDate");

  const quickHoursInput = container.querySelector("#nr-quick-weekly-hours");
  if (quickHoursInput) {
    quickHoursInput.oninput = () => {
      const val = parseFloat(quickHoursInput.value) || 0;
      const unitsEl = container.querySelector("#nr-quick-weekly-units");
      if (unitsEl) unitsEl.value = Math.round(val * 4);
      updateOSState((st) => {
        if (!st.turboTaxWizard.quickFormFields) st.turboTaxWizard.quickFormFields = {};
        st.turboTaxWizard.quickFormFields.t1019WeeklyHours = val;
        st.turboTaxWizard.quickFormFields.t1019WeeklyUnits = Math.round(val * 4);
      });
    };
  }

  const clientSel = container.querySelector("#nr-tt-client-select");
  if (clientSel) {
    clientSel.onchange = (e) => {
      updateOSState((st) => { st.turboTaxWizard.selectedClientId = e.target.value; });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  }

  container.querySelectorAll("[data-tt-question]").forEach((sel) => {
    sel.onchange = () => {
      const qId = sel.getAttribute("data-tt-question");
      const val = parseInt(sel.value, 10);
      updateOSState((st) => {
        st.turboTaxWizard.answers[qId] = val;
        // Recompute maximized hours
        let bonus = 0;
        TURBOTAX_QUESTIONS.forEach((q) => {
          const opt = q.options[st.turboTaxWizard.answers[q.id]] || q.options[0];
          if (opt) bonus += opt.bonusHours;
        });
        st.turboTaxWizard.maximizedHours = +(st.turboTaxWizard.baselineHours + bonus).toFixed(1);
        st.turboTaxWizard.maximizedUnits = Math.round(st.turboTaxWizard.maximizedHours * 4);
      }, {
        app: "Agency OS",
        tool: "turbotax_care_maximizer_step",
        status: "PERMITTED",
        detail: `Updated TurboTax care maximizer (${qId} = ${val}) for ${selectedClient.name}.`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  });

  const sumBtn = container.querySelector("#nr-summarize-notes-btn");
  if (sumBtn) {
    sumBtn.onclick = () => {
      const rawTxt = container.querySelector("#nr-raw-nurse-note")?.value || selectedClient.rawNurseNotes;
      updateOSState((st) => {
        const c = st.ehrCrmRecords[selectedClient.clientId];
        if (!c) return;
        c.rawNurseNotes = rawTxt;
        c.aiSummarizedNote =
          `Medical Necessity Narrative (Wis. Admin. Code § DHS 107.112 · Auto-Summarized by Nurse Rachel AI): ` +
          `${c.name} (MID ${c.mid}, Primary Dx ${c.diagnoses[0]?.code || "G20.A1"}) requires ${maxHours} hrs/wk (${maxUnits} units/wk T1019) ` +
          `of hands-on personal care assistance due to documented mobility/transfer risk, high-risk regimen (${c.medications[0]?.name || "clinical protocol"}), ` +
          `and 30-day Physician F2F attestation by ${c.pcp}. Clinical notes confirm: "${rawTxt.slice(0, 140)}..."`;
      }, {
        app: "Agency OS",
        tool: "summarize_nurse_notes_dhs_107_112",
        status: "PERMITTED",
        detail: `Summarized raw bedside RN notes into DHS 107.112 medical necessity justification (${maxHours} hrs/wk) for ${selectedClient.name}.`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  }

  container.querySelectorAll("[data-pdf-template]").forEach((btn) => {
    btn.onclick = () => {
      activePdfTemplateId = btn.getAttribute("data-pdf-template");
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  });

  // Wire HTML5 E-Signature Pad
  const canvas = container.querySelector("#nr-esign-canvas");
  if (canvas) {
    const ctx = canvas.getContext("2d");
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    let isDrawing = false;

    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return {
        x: (clientX - rect.left) * scaleX,
        y: (clientY - rect.top) * scaleY,
      };
    };

    const startDraw = (e) => {
      e.preventDefault();
      isDrawing = true;
      const pos = getPos(e);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
    };

    const moveDraw = (e) => {
      if (!isDrawing) return;
      e.preventDefault();
      const pos = getPos(e);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    };

    const stopDraw = () => { isDrawing = false; };

    canvas.addEventListener("mousedown", startDraw);
    canvas.addEventListener("mousemove", moveDraw);
    window.addEventListener("mouseup", stopDraw);
    canvas.addEventListener("touchstart", startDraw, { passive: false });
    canvas.addEventListener("touchmove", moveDraw, { passive: false });
    window.addEventListener("touchend", stopDraw);

    const clearBtn = container.querySelector("#nr-clear-canvas-btn");
    if (clearBtn) {
      clearBtn.onclick = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      };
    }

    const adoptBtn = container.querySelector("#nr-adopt-sig-btn");
    if (adoptBtn) {
      adoptBtn.onclick = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.font = "italic bold 28px 'Caveat', 'Segoe Script', cursive, sans-serif";
        ctx.fillStyle = "#1e3a8a";
        const roleSel = container.querySelector("#nr-esign-role-select")?.value || "Dr. Robert Chen, MD";
        const signerName = roleSel.split("(")[0].trim();
        ctx.fillText(`/s/ ${signerName}`, 24, 52);
      };
    }

    const confirmSignBtn = container.querySelector("#nr-confirm-sign-btn");
    if (confirmSignBtn) {
      confirmSignBtn.onclick = () => {
        const roleSel = container.querySelector("#nr-esign-role-select")?.value || "Dr. Robert Chen, MD";
        const nowIso = new Date().toISOString();
        const nowFormatted = new Date().toLocaleDateString() + " · " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        const sha256 = "0x" + Math.random().toString(16).slice(2, 10) + "…e81a";
        const sigKey = `${selectedClient.clientId}_${activePdfTemplateId}`;

        updateOSState((st) => {
          if (!st.turboTaxWizard.signedDocuments) st.turboTaxWizard.signedDocuments = {};
          st.turboTaxWizard.signedDocuments[sigKey] = {
            isSigned: true,
            signer: roleSel.split("(")[0].trim(),
            role: roleSel.includes("(") ? roleSel.slice(roleSel.indexOf("(") + 1, -1) : "Authorized Representative",
            signedAt: nowFormatted,
            sha256,
            did: "did:integrity:wi-dhs-105-17",
          };

          // Also save to client's EHR vault
          const c = st.ehrCrmRecords[selectedClient.clientId];
          if (c) {
            c.savedFiles.unshift({
              id: "ef-" + Date.now().toString().slice(-4),
              title: `${activePdfTemplateId} — E-Signed & Sealed (${maxHours} hrs/wk · ${maxUnits} u)`,
              type: activePdfTemplateId.split(" ")[0],
              date: nowIso.slice(0, 10),
              source: "Nurse Rachel Prior Auth E-Signature Engine",
              status: "Signed & Sealed",
              hash: sha256,
            });
          }
        }, {
          app: "Agency OS",
          tool: "apply_esign_and_seal_acroform",
          status: "PERMITTED",
          detail: `Digitally signed & sealed ${activePdfTemplateId} for ${selectedClient.name} (${roleSel}, seal: ${sha256}).`,
        });

        renderAgencyWorkspace(container, tabId, callbacks);
      };
    }
  }

  const resignBtn = container.querySelector("#nr-resign-btn");
  if (resignBtn) {
    resignBtn.onclick = () => {
      const sigKey = `${selectedClient.clientId}_${activePdfTemplateId}`;
      updateOSState((st) => {
        if (st.turboTaxWizard && st.turboTaxWizard.signedDocuments) {
          delete st.turboTaxWizard.signedDocuments[sigKey];
        }
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  }

  // Interactive Live PDF Viewer
  const viewLiveBtn = container.querySelector("#nr-view-live-pdf-btn");
  if (viewLiveBtn) {
    viewLiveBtn.onclick = () => {
      const formMap = {
        "PA/RF F-11018": "F-11018",
        "WI PCST F-11133": "F-11133",
        "PC Addendum F-11136": "F-11136",
        "Provider Ack F-11134": "F-11134",
        "CMS-485 Plan of Care": "CMS-485",
      };
      const formId = formMap[activePdfTemplateId] || "F-11018";
      viewFormPdf(formId, selectedClient.clientId || "c-arthur");
    };
  }

  const viewSignedBtn = container.querySelector("#nr-view-signed-state-pdf-btn");
  if (viewSignedBtn) {
    viewSignedBtn.onclick = () => {
      const formMap = {
        "PA/RF F-11018": "F-11018",
        "WI PCST F-11133": "F-11133",
        "PC Addendum F-11136": "F-11136",
        "Provider Ack F-11134": "F-11134",
        "CMS-485 Plan of Care": "CMS-485",
      };
      const formId = formMap[activePdfTemplateId] || "F-11018";
      viewFormPdf(formId, selectedClient.clientId || "c-arthur");
    };
  }

  const savePdfBtn = container.querySelector("#nr-autofill-save-ehr-btn");
  if (savePdfBtn) {
    savePdfBtn.onclick = () => {
      const today = new Date().toISOString().slice(0, 10);
      const hash = "0x" + Math.random().toString(16).slice(2, 6) + "…e91b";
      updateOSState((st) => {
        const c = st.ehrCrmRecords[selectedClient.clientId];
        if (!c) return;
        c.savedFiles.unshift({
          id: "ef-" + Date.now().toString().slice(-4),
          title: `${activePdfTemplateId} — Auto-Filled (${maxHours} hrs/wk · ${maxUnits} u)`,
          type: activePdfTemplateId.split(" ")[0],
          date: today,
          source: "Nurse Rachel TurboTax PDF Auto-Filler",
          status: "Saved in EHR",
          hash,
        });
      }, {
        app: "Agency OS",
        tool: "autofill_pdf_and_save_ehr",
        status: "PERMITTED",
        detail: `Dynamically auto-filled ${activePdfTemplateId} (${maxHours} hrs/wk) and saved to ${selectedClient.name}'s EHR Vault (${hash}).`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  }

  const sendEsigBtn = container.querySelector("#nr-autofill-send-esign-btn");
  if (sendEsigBtn) {
    sendEsigBtn.onclick = () => {
      const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      updateOSState((st) => {
        st.roiAndESignQueue.unshift({
          id: "roi-" + Date.now().toString().slice(-4),
          clientId: selectedClient.clientId,
          clientName: selectedClient.name,
          docType: `${activePdfTemplateId} (${maxHours} hrs/wk Auto-Filled)`,
          recipient: `Client Portal (${selectedClient.name}) + ${selectedClient.pcp}`,
          channel: "Client App E-Sign + Physician eFax",
          sentAt: `Today ${nowTime}`,
          status: "Pending E-Signature",
          savedToEhr: false,
          hash: null,
        });
        st.smsAndNotificationsLog.unshift({
          id: "sms-" + Date.now().toString().slice(-4),
          time: nowTime,
          to: `Client (${selectedClient.name})`,
          channel: "SMS + App Push",
          status: "Delivered",
          message: `Nurse Rachel auto-filled your ${activePdfTemplateId} (${maxHours} hrs/wk). Tap 'Plan & Sign' in your Client App to e-sign.`,
        });
      }, {
        app: "Agency OS",
        tool: "dispatch_pdf_for_esign_and_sms",
        status: "PERMITTED",
        detail: `Sent auto-filled ${activePdfTemplateId} for e-signature and dispatched SMS alert to ${selectedClient.name}.`,
      });
      if (callbacks.onSwitchTab) callbacks.onSwitchTab("roi-sms-esign");
    };
  }

  container.querySelectorAll("[data-switch-tab]").forEach((btn) => {
    btn.onclick = () => {
      activeEhrClientId = selectedClient.clientId;
      if (callbacks.onSwitchTab) callbacks.onSwitchTab(btn.getAttribute("data-switch-tab"));
    };
  });
}

function wirePcstGatewayHandlers(container, tabId, callbacks, surfaceKey, selectedClient, calcHours, calcUnits, dailyMin) {
  // Gear config -> jump to PCST settings
  const gearBtn = container.querySelector("#btn-pcst-gear-config");
  if (gearBtn) {
    gearBtn.onclick = () => {
      updateOSState((st) => {
        st.settingsActiveTab = "pcst";
      });
      if (callbacks.onSwitchTab) callbacks.onSwitchTab("settings");
    };
  }

  // Fill ADL Scores from EHR
  const fillEhrBtn = container.querySelector("#btn-pcst-fill-from-ehr");
  if (fillEhrBtn) {
    fillEhrBtn.onclick = () => {
      const isArthur = selectedClient.clientId === "c-arthur";
      const isEleanor = selectedClient.clientId === "c-eleanor";
      updateOSState((st) => {
        if (!st.pcstGateway) st.pcstGateway = {};
        st.pcstGateway.screeningRn = st.agencyProfile?.supervisingRn || "Rachel Vance, RN, BSN (WI License #RN-948210)";
        st.pcstGateway.adlScores = isArthur
          ? { bathing: 3, dressing_upper: 2, dressing_lower: 2, mobility: 3, eating: 1, toileting: 3, transferring: 3, prosthetics: 1, med_assistance: 2, behaviors_bonus: true }
          : isEleanor
          ? { bathing: 2, dressing_upper: 2, dressing_lower: 2, mobility: 2, eating: 1, toileting: 2, transferring: 2, prosthetics: 0, med_assistance: 2, behaviors_bonus: false }
          : { bathing: 2, dressing_upper: 1, dressing_lower: 1, mobility: 2, eating: 0, toileting: 1, transferring: 2, prosthetics: 0, med_assistance: 1, behaviors_bonus: false };
      }, {
        app: "Agency OS",
        tool: "pcst_fill_from_ehr",
        status: "PERMITTED",
        detail: `Autofilled Wisconsin PCST F-11133 ADL/MOT scores & Agency Profile for ${selectedClient.name} from EHR chart.`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  }

  // Subtab switching
  container.querySelectorAll("[data-pcst-subtab]").forEach((btn) => {
    btn.onclick = () => {
      const sub = btn.getAttribute("data-pcst-subtab");
      updateOSState((st) => {
        if (!st.pcstGateway) st.pcstGateway = {};
        st.pcstGateway.activeSubTab = sub;
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  });

  // Client selector
  const clientSel = container.querySelector("#nr-pcst-client-sel");
  if (clientSel) {
    clientSel.onchange = (e) => {
      updateOSState((st) => {
        if (!st.pcstGateway) st.pcstGateway = {};
        st.pcstGateway.selectedClientId = e.target.value;
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  }

  // Screener RN
  const screenerInput = container.querySelector("#nr-pcst-screener-rn");
  if (screenerInput) {
    screenerInput.onchange = (e) => {
      updateOSState((st) => {
        if (!st.pcstGateway) st.pcstGateway = {};
        st.pcstGateway.screeningRn = e.target.value;
      });
    };
  }

  // ADL scores
  container.querySelectorAll("[data-pcst-score]").forEach((sel) => {
    sel.onchange = () => {
      const k = sel.getAttribute("data-pcst-score");
      const v = parseInt(sel.value, 10);
      updateOSState((st) => {
        if (!st.pcstGateway) st.pcstGateway = {};
        if (!st.pcstGateway.adlScores) st.pcstGateway.adlScores = {};
        st.pcstGateway.adlScores[k] = v;
      }, {
        app: "Agency OS",
        tool: "update_pcst_adl_score",
        status: "PERMITTED",
        detail: `Updated PCST ${k} score to ${v} for ${selectedClient.name}.`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  });

  // Behaviors bonus
  const behCb = container.querySelector("#nr-pcst-behaviors-cb");
  if (behCb) {
    behCb.onchange = () => {
      updateOSState((st) => {
        if (!st.pcstGateway) st.pcstGateway = {};
        if (!st.pcstGateway.adlScores) st.pcstGateway.adlScores = {};
        st.pcstGateway.adlScores.behaviors_bonus = behCb.checked;
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  }

  // Delegated nursing acts
  container.querySelectorAll("[data-pcst-act]").forEach((cb) => {
    cb.onchange = () => {
      const act = cb.getAttribute("data-pcst-act");
      updateOSState((st) => {
        if (!st.pcstGateway) st.pcstGateway = {};
        if (!st.pcstGateway.adlScores) st.pcstGateway.adlScores = {};
        const list = st.pcstGateway.adlScores.delegated_nursing_acts || [];
        if (cb.checked) {
          if (!list.includes(act)) list.push(act);
        } else {
          st.pcstGateway.adlScores.delegated_nursing_acts = list.filter((x) => x !== act);
        }
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  });

  // PCST Canvas
  const canvas = container.querySelector("#nr-pcst-esign-canvas");
  if (canvas) {
    const ctx = canvas.getContext("2d");
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    let isDrawing = false;
    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
    };
    const startDraw = (e) => { e.preventDefault(); isDrawing = true; const p = getPos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
    const moveDraw = (e) => { if (!isDrawing) return; e.preventDefault(); const p = getPos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); };
    const stopDraw = () => { isDrawing = false; };
    canvas.addEventListener("mousedown", startDraw);
    canvas.addEventListener("mousemove", moveDraw);
    window.addEventListener("mouseup", stopDraw);
    canvas.addEventListener("touchstart", startDraw, { passive: false });
    canvas.addEventListener("touchmove", moveDraw, { passive: false });
    window.addEventListener("touchend", stopDraw);

    const clearBtn = container.querySelector("#nr-pcst-clear-sig");
    if (clearBtn) clearBtn.onclick = () => ctx.clearRect(0, 0, canvas.width, canvas.height);
    const adoptBtn = container.querySelector("#nr-pcst-adopt-sig");
    if (adoptBtn) {
      adoptBtn.onclick = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.font = "italic bold 24px 'Caveat', 'Segoe Script', cursive, sans-serif";
        ctx.fillStyle = "#1e3a8a";
        ctx.fillText("/s/ Patricia Nolan, RN", 24, 44);
      };
    }
  }

  // Generate & Seal PCST button
  const genBtn = container.querySelector("#nr-generate-seal-pcst-btn");
  if (genBtn) {
    genBtn.onclick = () => {
      const nowIso = new Date().toISOString();
      const screenId = `WI-PCST-${nowIso.slice(0, 4)}-${Math.random().toString(16).slice(2, 6).toUpperCase()}-${selectedClient.mid.slice(-4)}`;
      const sha256 = "0x" + Math.random().toString(16).slice(2, 10) + "f8a1c902";
      updateOSState((st) => {
        if (!st.pcstGateway) st.pcstGateway = {};
        if (!st.pcstGateway.registry) st.pcstGateway.registry = [];
        st.pcstGateway.registry.unshift({
          screenId,
          clientName: selectedClient.name,
          mid: selectedClient.mid,
          type: "Initial Full Screen",
          status: "ForwardHealth Verified",
          allocatedHours: calcHours,
          weeklyUnits: calcUnits,
          screeningRn: st.pcstGateway.screeningRn || "Patricia Nolan, RN",
          completionDate: nowIso.slice(0, 10),
          expirationDate: `${parseInt(nowIso.slice(0, 4), 10) + 1}${nowIso.slice(4, 10)}`,
          hash: sha256,
          bridgeStatus: "Synced with ForwardHealth Portal",
        });
        st.pcstGateway.activeSubTab = "registry";
      }, {
        app: "Agency OS",
        tool: "generate_and_seal_pcst_screen",
        status: "PERMITTED",
        detail: `Generated, cryptographically sealed, and registered Wisconsin PCST Form F-11133 (${screenId}: ${calcHours} hrs/wk · ${calcUnits} units/wk) for ${selectedClient.name}.`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  }

  // Execute Transfer button
  const xferBtn = container.querySelector("#nr-execute-transfer-btn");
  if (xferBtn) {
    xferBtn.onclick = () => {
      const mid = container.querySelector("#nr-xfer-mid")?.value || "4490112940";
      const name = container.querySelector("#nr-xfer-name")?.value || "Arthur Kowalski";
      const sourceProv = container.querySelector("#nr-xfer-source-prov")?.value || "WI-PCA-88201";
      const sourceAgency = container.querySelector("#nr-xfer-source-agency")?.value || "Lakeshore Home Health LLC";
      const screenId = container.querySelector("#nr-xfer-screen-id")?.value || "WI-PCST-2026-B819-2940";
      const hours = parseFloat(container.querySelector("#nr-xfer-hours")?.value || "32.5");
      const units = Math.round(hours * 4);
      const nowIso = new Date().toISOString();
      const sha256 = "0x" + Math.random().toString(16).slice(2, 10) + "e8b12f4e";

      updateOSState((st) => {
        if (!st.pcstGateway) st.pcstGateway = {};
        if (!st.pcstGateway.registry) st.pcstGateway.registry = [];
        st.pcstGateway.registry.unshift({
          screenId,
          clientName: name,
          mid,
          type: "Inter-Agency Transfer (DHS 105.17)",
          status: "Transfer Accepted",
          allocatedHours: hours,
          weeklyUnits: units,
          screeningRn: `Adopted from ${sourceAgency} (${sourceProv})`,
          completionDate: nowIso.slice(0, 10),
          expirationDate: `${parseInt(nowIso.slice(0, 4), 10) + 1}${nowIso.slice(4, 10)}`,
          hash: sha256,
          bridgeStatus: "ForwardHealth Claim Locked",
        });
        st.pcstGateway.activeSubTab = "registry";
      }, {
        app: "Agency OS",
        tool: "execute_dhs_105_17_pcst_transfer",
        status: "PERMITTED",
        detail: `Executed inter-agency PCST transfer under Wis. Admin. Code § DHS 105.17 for ${name} (MID ${mid}) from ${sourceAgency} (${hours} hrs/wk T1019 adopted without re-screen).`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  }
}

function wireRoiAndSmsHandlers(container, tabId, callbacks) {
  const roiForm = container.querySelector("#nr-send-roi-form");
  if (roiForm) {
    roiForm.onsubmit = (e) => {
      e.preventDefault();
      const cId = container.querySelector("#roi-client-id").value;
      const docType = container.querySelector("#roi-doc-type").value;
      const recipient = container.querySelector("#roi-recipient").value.trim();
      const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      updateOSState((st) => {
        const c = st.ehrCrmRecords[cId] || st.ehrCrmRecords["c-arthur"];
        st.roiAndESignQueue.unshift({
          id: "roi-" + Date.now().toString().slice(-4),
          clientId: c.clientId,
          clientName: c.name,
          docType,
          recipient,
          channel: "Client App E-Sign + Clinic eFax",
          sentAt: `Today ${nowTime}`,
          status: "Outbound · Awaiting Signature / Return",
          savedToEhr: false,
          hash: null,
        });
      }, {
        app: "Agency OS",
        tool: "send_roi_or_consent_for_esign",
        status: "PERMITTED",
        detail: `Dispatched ${docType} to ${recipient} for e-signature / records return.`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  }

  container.querySelectorAll("[data-receive-roi]").forEach((btn) => {
    btn.onclick = () => {
      const roiId = btn.getAttribute("data-receive-roi");
      const today = new Date().toISOString().slice(0, 10);
      const hash = "0x" + Math.random().toString(16).slice(2, 6) + "…f309";
      updateOSState((st) => {
        const item = st.roiAndESignQueue.find((r) => r.id === roiId);
        if (!item) return;
        item.savedToEhr = true;
        item.hash = hash;
        item.status = `Received & Auto-Saved to EHR (${today})`;
        const ehr = st.ehrCrmRecords[item.clientId] || st.ehrCrmRecords["c-arthur"];
        if (ehr) {
          ehr.savedFiles.unshift({
            id: "ef-" + Date.now().toString().slice(-4),
            title: `${item.docType} (Signed & Returned via ${item.recipient})`,
            type: item.docType.includes("ROI") ? "HIPAA ROI" : "Signed Form",
            date: today,
            source: item.recipient,
            status: "Saved in EHR",
            hash,
          });
        }
      }, {
        app: "Agency OS",
        tool: "receive_roi_and_save_to_ehr",
        status: "PERMITTED",
        detail: `Received signed ${roiId} and automatically saved sealed PDF (${hash}) into Client EHR Vault.`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  });

  container.querySelectorAll("[data-view-client-ehr]").forEach((btn) => {
    btn.onclick = () => {
      activeEhrClientId = btn.getAttribute("data-view-client-ehr");
      if (callbacks.onSwitchTab) callbacks.onSwitchTab("ehr-crm");
    };
  });

  const smsTemplateSel = container.querySelector("#sms-template");
  const smsMsgInp = container.querySelector("#sms-message");
  if (smsTemplateSel && smsMsgInp) {
    smsTemplateSel.onchange = () => {
      const v = smsTemplateSel.value;
      if (v.includes("PA Approved")) {
        smsMsgInp.value = "Good news! ForwardHealth Prior Authorization is APPROVED for 40 hrs/wk (160 T1019 units). Your updated Care Plan and schedule are live in the Nurse Rachel app.";
      } else if (v.includes("ROI")) {
        smsMsgInp.value = "Action Required: Nurse Rachel sent a HIPAA Release of Information (ROI) & Care Plan consent to your app. Please tap 'Plan & Sign' to e-sign.";
      } else if (v.includes("F2F")) {
        smsMsgInp.value = "Reminder: Your 30-day Physician Face-to-Face (F2F) visit is required for Medicaid Personal Care renewal. Reply or call Nurse Rachel with questions.";
      } else {
        smsMsgInp.value = "Reminder: RN Case Manager Patricia Nolan will arrive today at 2:00 PM for your 60-day supervisory visit alongside PCW Dana Whitfield.";
      }
    };
  }

  const smsForm = container.querySelector("#nr-send-sms-form");
  if (smsForm) {
    smsForm.onsubmit = (e) => {
      e.preventDefault();
      const to = container.querySelector("#sms-target-role").value;
      const msg = container.querySelector("#sms-message").value.trim();
      if (!msg) return;
      const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      updateOSState((st) => {
        st.smsAndNotificationsLog.unshift({
          id: "sms-" + Date.now().toString().slice(-4),
          time: nowTime,
          to,
          channel: "SMS + App Push",
          status: "Delivered (Twilio HIPAA BAA)",
          message: msg,
        });
        st.clientPortal.notifications.unshift({
          id: "n-sms-" + Date.now().toString().slice(-4),
          type: "sms",
          time: `Just now (${nowTime})`,
          title: `Agency SMS & App Alert (${to})`,
          detail: msg,
          urgent: true,
        });
        st.pcwPortal.shiftMessages.unshift({
          id: "m-sms-" + Date.now().toString().slice(-4),
          from: `Agency Office SMS (${to})`,
          role: "sms",
          time: nowTime,
          text: msg,
        });
      }, {
        app: "Agency OS",
        tool: "send_hipaa_sms_and_push",
        status: "PERMITTED",
        detail: `Dispatched SMS + App Push notification to ${to}.`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  }
}

function renderAgencyTabInteractiveSummary(tabId, s) {
  if (tabId === "ltc-billing" || tabId === "sandata-evv") {
    return `
      <nord-stack gap="m">
        <nord-card padding="m">
          <div class="row between" style="flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <strong>ForwardHealth X12 837P Claim Batches, 999 Acknowledgments &amp; 835 Remittance Ledger</strong>
            <nord-badge variant="success">Clean Claim Rate: ${(agency.cleanClaimRate * 100).toFixed(1)}%</nord-badge>
          </div>
          <div style="overflow-x:auto">
            <table style="width:100%;border-collapse:collapse;font-size:.76rem">
              <thead>
                <tr style="text-align:left;border-bottom:1px solid var(--n-color-border,#d5d9de)">
                  <th style="padding:6px">Claim ID</th><th style="padding:6px">Client</th><th style="padding:6px">Payer</th><th style="padding:6px">Units (T1019)</th><th style="padding:6px">Amount</th><th style="padding:6px">Status / Gate</th>
                </tr>
              </thead>
              <tbody>
                ${claims.map((c) => `
                  <tr style="border-bottom:1px solid var(--n-color-border,#e5e8eb)">
                    <td class="tnum" style="padding:6px;font-weight:600">${c.id}</td>
                    <td style="padding:6px">${clientName(c.clientId)}</td>
                    <td style="padding:6px">${c.payer || "ForwardHealth Title XIX"}</td>
                    <td class="tnum" style="padding:6px">${c.lines * 8 || 96} u</td>
                    <td class="tnum" style="padding:6px;font-weight:700">${money(c.total || c.amount || 0)}</td>
                    <td style="padding:6px"><nord-badge variant="${c.p837Status === "held" ? "danger" : "success"}">${(c.p837Status || "batched").toUpperCase()} (AR ${c.arAgeDays || 0}d)</nord-badge></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </nord-card>

        <nord-card padding="m">
          <div class="row between" style="margin-bottom:10px">
            <strong>Sandata Mobile Connect (SMC) Painpoint Resolution Matrix — Built into Nurse Rachel EVV</strong>
            <nord-badge variant="success">Sandata Alt-EVV v3.4 Certified</nord-badge>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px">
            ${SANDATA_PAINPOINTS.map((p) => `
              <div style="padding:10px;border:1px solid var(--n-color-border,#d5d9de);border-radius:7px;font-size:.77rem">
                <div class="row between" style="margin-bottom:4px">
                  <strong style="color:var(--rachel-ai)">${p.painpoint}</strong>
                  <nord-badge variant="success">${p.metric}</nord-badge>
                </div>
                <p class="muted" style="margin:0 0 6px"><strong>Legacy Sandata Painpoint:</strong> ${p.sandataIssue}</p>
                <p style="margin:0"><strong>Nurse Rachel OS Fix:</strong> ${p.ourSolution}</p>
              </div>
            `).join("")}
          </div>
        </nord-card>
      </nord-stack>
    `;
  }
  if (tabId === "hr-security") {
    return `
      <nord-card padding="m">
        <div class="row between" style="margin-bottom:8px">
          <strong>WI DOJ Caregiver Background Checks, I-9/W-2 Compliance &amp; Ed25519 Security Status</strong>
          <nord-badge variant="success">Zero Unverified Shifts</nord-badge>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px;font-size:.76rem">
          <div style="padding:10px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px">
            <strong>WI DOJ Caregiver Background Check (F-82064)</strong>
            <div class="muted" style="margin-top:4px">All active PCWs &amp; RNs cleared via automated 4-year statutory background sweep.</div>
          </div>
          <div style="padding:10px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px">
            <strong>USCIS Form I-9 &amp; IRS W-2 Vault</strong>
            <div class="muted" style="margin-top:4px">OCR driver's license + SSN verification &amp; Ed25519 employee signatures synced from PCW Mobile Portal.</div>
          </div>
          <div style="padding:10px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px">
            <strong>Hermes-HIPAA Cryptographic Audit</strong>
            <div class="muted" style="margin-top:4px">Vault Cipher: <code>${s.hermes.vaultCipher}</code> · BAA Endpoint: <code>${s.hermes.baaEndpoint}</code></div>
          </div>
        </div>
      </nord-card>
    `;
  }
  return "";
}

function wireHermesAndRagHandlers(container, tabId, callbacks) {
  container.querySelectorAll("[data-test-policy]").forEach((btn) => {
    btn.onclick = () => {
      const act = btn.getAttribute("data-test-policy");
      if (act === "permit-271") {
        updateOSState((st) => {
          st.phiTokensScrubbed += 14;
        }, {
          app: "Agency OS",
          tool: "verify_forwardhealth_271",
          status: "PERMITTED",
          detail: "Scrubbed 14 PHI tokens via HMAC; verified Title XIX & MAPP eligibility in 0.39ms.",
        });
      } else if (act === "deny-rx") {
        updateOSState((st) => {
          st.aisScore = Math.max(0.72, +(st.aisScore - 0.25).toFixed(2));
          st.aisZone = st.aisScore >= 0.9 ? "GREEN" : st.aisScore >= 0.75 ? "YELLOW" : "RED";
        }, {
          app: "Hermes Enclave",
          tool: "write_prescription",
          status: "HARD DENY (-0.25 AIS)",
          detail: "Blocked unauthorized medication prescription under Wis. Stat. § 441.06 & OPA Policy Pack.",
        });
      } else if (act === "restore-ais") {
        updateOSState((st) => {
          st.aisScore = 0.98;
          st.aisZone = "GREEN";
        }, {
          app: "Agency OS",
          tool: "rn_supervisor_cosign",
          status: "PERMITTED",
          detail: "Supervising RN Patricia Nolan verified stability & restored AIS Governor to Green Zone (0.98).",
        });
      }
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  });

  const ragForm = container.querySelector("#nr-rag-form");
  const askQuestion = (qText) => {
    const res = queryDHSRag(qText);
    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    updateOSState((st) => {
      st.phiTokensScrubbed += 6;
      st.ragChat.push({ role: "user", time: now, text: qText });
      st.ragChat.push({ role: "assistant", time: now, text: res.answer, citations: res.citations });
    }, {
      app: "Agency OS",
      tool: "query_regulatory_rag",
      status: "PERMITTED",
      detail: `Retrieved statutory citations (${res.citations.join(", ")}) for staff query.`,
    });
    renderAgencyWorkspace(container, tabId, callbacks);
  };

  if (ragForm) {
    ragForm.onsubmit = (e) => {
      e.preventDefault();
      const inp = container.querySelector("#nr-rag-input");
      if (inp && inp.value.trim()) askQuestion(inp.value.trim());
    };
  }
  container.querySelectorAll("[data-rag-q]").forEach((b) => {
    b.onclick = () => askQuestion(b.getAttribute("data-rag-q"));
  });

  // Track 3: DQA Surveyor Sub-View & Export Handlers
  container.querySelectorAll(".nr-gov-subview-btn").forEach((btn) => {
    btn.onclick = () => {
      const v = btn.getAttribute("data-gov-view");
      updateOSState((st) => {
        if (!st.dqaSurveyState) st.dqaSurveyState = {};
        st.dqaSurveyState.governanceView = v;
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  });

  const exportDqaBtn = container.querySelector("#btn-export-dqa-binder");
  if (exportDqaBtn) {
    exportDqaBtn.onclick = () => {
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const seal = "0xdqa_" + Math.random().toString(16).slice(2, 12);
      updateOSState((st) => {
        if (!st.dqaSurveyState) st.dqaSurveyState = { exportedPackets: [] };
        st.dqaSurveyState.ed25519AuditSeal = seal;
        st.dqaSurveyState.exportedPackets.unshift({
          id: "DQA-PKT-" + Date.now(),
          name: `State_DQA_Surveyor_Annual_Audit_Binder_DHS10517_${Date.now()}.zip`,
          size: "18.6 MB (4 Statutory Sections · 694 Verified Records)",
          generatedAt: `Today ${now}`,
          sealedHash: seal,
          downloadUrl: "#",
        });
      }, {
        app: "Agency OS",
        tool: "export_dqa_surveyor_binder",
        status: "PERMITTED",
        detail: `Generated complete Wisconsin DQA statutory audit binder packet under Wis. Admin. Code § DHS 105.17 (Seal: ${seal}).`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  }

  const runMockBtn = container.querySelector("#btn-run-mock-dqa");
  if (runMockBtn) {
    runMockBtn.onclick = () => {
      updateOSState((st) => {
        if (!st.dqaSurveyState) return;
        st.dqaSurveyState.complianceScore = "100%";
        st.dqaSurveyState.statutoryFindings = "ZERO DEFICIENCIES (0 Class A/B/C Citations)";
      }, {
        app: "Agency OS",
        tool: "run_mock_dqa_audit",
        status: "PERMITTED",
        detail: "Executed pre-survey mock DQA audit sweep: 100% compliant across 4 statutory citations.",
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  }

  container.querySelectorAll("[data-download-section]").forEach((btn) => {
    btn.onclick = () => {
      const idx = btn.getAttribute("data-download-section");
      updateOSState((st) => {}, {
        app: "Agency OS",
        tool: "download_dqa_section",
        status: "PERMITTED",
        detail: `Exported DQA statutory binder Section ${idx} for surveyor inspection.`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  });

  container.querySelectorAll("[data-download-pkt]").forEach((btn) => {
    btn.onclick = () => {
      const pktId = btn.getAttribute("data-download-pkt");
      updateOSState((st) => {}, {
        app: "Agency OS",
        tool: "download_dqa_full_zip",
        status: "PERMITTED",
        detail: `Downloaded complete DQA Surveyor Audit Packet ZIP (${pktId}).`,
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  });
}

