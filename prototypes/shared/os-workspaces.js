/* Interactive Cloud Operating System Workspaces (`os-workspaces.js`)
 * Implements the unified, live-synced interactive modules for all 4 apps:
 *  1. Agency Desktop Cloud OS (Modular Configurable Grid, Hermes-HIPAA Agent Harness, DHS/ForwardHealth RAG)
 *  2. RN Field Companion Mobile App (Initial Assessments, 60-Day, Yearly Renewals, 4-in-1 Ambient Scribe, Client Contact)
 *  3. PCW Field & Job Portal Mobile App (Cures Act EVV, Sandata Painpoint Fixes, Local 1.8B Agent ADL Variance, Academy Quizzes, I-9/W-2/ID/DOJ/Payroll, Comms)
 *  4. Client & Family Care Portal App (Appointments/Notifications, Nurse Rachel Clinical Avatar & Care Plan Explainer, E-Signature, Video/Voice Call Request, Hospital/LTC Log) */
import { APPS } from "./manifest.js";
import { agency, visits, authorizations, claims, clientName, workerName, money } from "./fixtures.js";
import { icon } from "./icons.js";
import {
  getOSState,
  updateOSState,
  KANBAN_STAGES,
  TURBOTAX_QUESTIONS,
  SANDATA_PAINPOINTS,
  DHS_RAG_CORPUS,
  queryDHSRag,
} from "./os-state.js";
import { openAppSSOModal } from "./navbars.js";

/** Professional Clinical Avatar SVG for Nurse Rachel AI Agent */
export function renderNurseRachelAvatarSVG(size = 80) {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Nurse Rachel Professional Clinical Avatar">
      <circle cx="60" cy="60" r="58" fill="#EEF2FF" stroke="#6366F1" stroke-width="3"/>
      <!-- Clinical Halo Pulse -->
      <circle cx="60" cy="48" r="34" fill="#E0E7FF"/>
      <!-- Shoulders / Clinical Navy Scrubs & White Lab Coat -->
      <path d="M20 112C23 86 39 76 60 76C81 76 97 86 100 112" fill="#1E293B"/>
      <path d="M30 112C33 90 44 80 60 80C76 80 87 90 90 112" fill="#FFFFFF"/>
      <!-- Scrub V-Neck -->
      <path d="M49 80L60 98L71 80" fill="#3B82F6"/>
      <!-- Stethoscope -->
      <path d="M43 82C43 96 50 104 60 104C70 104 77 96 77 82" stroke="#475569" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="75" cy="98" r="5.5" fill="#94A3B8" stroke="#1E293B" stroke-width="2"/>
      <!-- RN Gold Clinical Badge -->
      <rect x="33" y="92" width="16" height="10" rx="2" fill="#EEF2FF" stroke="#6366F1" stroke-width="1.5"/>
      <text x="41" y="99.5" text-anchor="middle" fill="#3730A3" font-size="6.5" font-family="sans-serif" font-weight="700">RN AI</text>
      <!-- Neck & Face -->
      <rect x="53" y="64" width="14" height="14" rx="6" fill="#F5CBA7"/>
      <ellipse cx="60" cy="47" rx="20" ry="23" fill="#FAD7BD"/>
      <!-- Professional Hair (Warm Espresso Updo) -->
      <path d="M39 46C39 28 48 20 60 20C72 20 81 28 81 46C81 36 74 30 60 30C46 30 39 36 39 46Z" fill="#2C1E18"/>
      <circle cx="60" cy="19" r="9" fill="#2C1E18"/>
      <!-- Warm Reassuring Eyes & Glasses -->
      <rect x="45" y="41" width="12" height="8" rx="3" stroke="#334155" stroke-width="1.6" fill="rgba(255,255,255,0.35)"/>
      <rect x="63" y="41" width="12" height="8" rx="3" stroke="#334155" stroke-width="1.6" fill="rgba(255,255,255,0.35)"/>
      <line x1="57" y1="45" x2="63" y2="45" stroke="#334155" stroke-width="1.6"/>
      <circle cx="51" cy="45" r="2" fill="#1E293B"/>
      <circle cx="69" cy="45" r="2" fill="#1E293B"/>
      <!-- Warm Smile -->
      <path d="M53 57C55.5 60.5 64.5 60.5 67 57" stroke="#B45309" stroke-width="2.2" stroke-linecap="round"/>
    </svg>
  `;
}

/** Render the Screen Switcher Strip for the current Tab (shows all Stitch Mocks & Nord Heroes in this tab) */
function renderTabScreenGallery(appKey, tabId, onOpenMock) {
  const app = APPS[appKey];
  const tabScreens = app.screens
    .map((s, idx) => ({ ...s, idx }))
    .filter((s) => s.tab === tabId);
  if (!tabScreens.length) return "";

  return `
    <nord-card padding="m" style="margin-top:12px">
      <div class="row between" style="flex-wrap:wrap;gap:8px;margin-bottom:8px">
        <div class="row" style="gap:8px">
          <span class="badge-ai">${icon("doc")} Mock Pages in This Section (${tabScreens.length})</span>
          <span class="muted" style="font-size:.75rem">Click any screen below to open the full Stitch Mock or Nord Hero view</span>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px">
        ${tabScreens.map((s) => `
          <div class="nr-mock-tile" style="padding:9px 10px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px;background:var(--n-color-surface,#fff);display:flex;flex-direction:column;justify-content:space-between;gap:6px">
            <div>
              <div class="row between" style="gap:4px">
                <strong style="font-size:.78rem;line-height:1.25">${s.title}</strong>
                ${s.hero ? `<nord-badge variant="highlight">Hero</nord-badge>` : `<nord-badge>Mock</nord-badge>`}
              </div>
              <p class="muted" style="margin:4px 0 0;font-size:.7rem;line-height:1.3">${s.rachel || ""}</p>
            </div>
            <div class="row" style="gap:6px;margin-top:4px">
              <nord-button size="s" variant="primary" data-open-screen="${s.idx}" data-open-mode="stitch">Open Stitch Mock</nord-button>
              ${s.hero ? `<nord-button size="s" data-open-screen="${s.idx}" data-open-mode="hero">Nord Hero</nord-button>` : ""}
            </div>
          </div>
        `).join("")}
      </div>
    </nord-card>
  `;
}

function wireGalleryButtons(container, onOpenMock) {
  container.querySelectorAll("[data-open-screen]").forEach((btn) => {
    btn.onclick = () => {
      const idx = parseInt(btn.getAttribute("data-open-screen"), 10);
      const mode = btn.getAttribute("data-open-mode") || "stitch";
      if (onOpenMock) onOpenMock(idx, mode);
    };
  });
}

/* ==========================================================================
 * 1. AGENCY DESKTOP CLOUD OS & AGENCY MANAGER MOBILE PARITY WORKSPACES
 * ========================================================================== */
let activeEhrClientId = "c-arthur";
let activePdfTemplateId = "PA/RF F-11018";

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
    const enabledMods = s.desktopConfig.modules.filter((m) => m.enabled);
    container.innerHTML = `
      <div style="${wrapStyle}">
        <nord-stack gap="m">
          <!-- Configurable Modular & Anywhere Parity Header -->
          <nord-card padding="m">
            <div class="row between" style="flex-wrap:wrap;gap:10px">
              <div>
                <div class="row" style="gap:8px;flex-wrap:wrap">
                  <span class="badge-ai">${icon("grid")} ${isMobileParity ? "Agency Manager Mobile (100% Desktop Parity)" : "Agency Desktop Cloud OS · Referral → PA Kanban"}</span>
                  <nord-badge variant="success">Preset: ${s.desktopConfig.preset.toUpperCase()}</nord-badge>
                  <nord-badge variant="highlight">Hermes-HIPAA: ${s.aisZone} (${s.aisScore.toFixed(2)})</nord-badge>
                </div>
                <h2 style="margin:4px 0 2px;font-size:${isMobileParity ? "1.05rem" : "1.25rem"}">
                  End-to-End Referral → ForwardHealth 271 → Initial RN → 30d MD F2F &amp; ROI → PA Approval Kanban
                </h2>
                <p class="muted" style="margin:0;font-size:.78rem">
                  Signed in as <strong>${user.name}</strong> (${user.credential}) · Manage your agency from the office desktop or anywhere in the world on mobile with 100% feature parity.
                </p>
              </div>
              <div class="row" style="gap:6px;flex-wrap:wrap">
                <select id="nr-preset-select" class="nr-input" style="width:auto;font-weight:600;font-size:.75rem">
                  <option value="rn-case-manager" ${s.desktopConfig.preset === "rn-case-manager" ? "selected" : ""}>Preset: RN Case Manager (Full OS)</option>
                  <option value="billing-revenue" ${s.desktopConfig.preset === "billing-revenue" ? "selected" : ""}>Preset: Title XIX Billing &amp; 837P</option>
                  <option value="intake-dispatch" ${s.desktopConfig.preset === "intake-dispatch" ? "selected" : ""}>Preset: Intake, 271, ROI &amp; PA</option>
                  <option value="executive-compliance" ${s.desktopConfig.preset === "executive-compliance" ? "selected" : ""}>Preset: Executive &amp; State Auditor</option>
                </select>
                <nord-button size="s" id="nr-toggle-new-referral" variant="primary">${icon("plus")}&nbsp;New Client Referral</nord-button>
                <nord-button size="s" id="nr-toggle-customizer">${icon("settings")}&nbsp;Pods (${enabledMods.length}/${s.desktopConfig.modules.length})</nord-button>
                <nord-button size="s" id="nr-open-agency-sso">${icon("google")}&nbsp;SSO</nord-button>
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

            <!-- Modular Workspace Customizer -->
            <div id="nr-module-customizer" hidden style="margin-top:12px;padding-top:12px;border-top:1px solid var(--n-color-border,#d5d9de)">
              <div class="row between" style="margin-bottom:8px">
                <strong style="font-size:.82rem">Modular Workspace Customizer — Toggle &amp; Size Office Pods</strong>
                <span class="muted" style="font-size:.75rem">Changes sync across Desktop &amp; Mobile Parity</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:8px">
                ${s.desktopConfig.modules.map((m, i) => `
                  <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px;font-size:.76rem;cursor:pointer">
                    <span><input type="checkbox" data-mod-toggle="${i}" ${m.enabled ? "checked" : ""}/> <strong>${m.title}</strong></span>
                    <button type="button" class="nr-sso-trigger-pill" data-mod-span="${i}">${m.span === 12 ? "Full 12c" : "Half 6c"}</button>
                  </label>
                `).join("")}
              </div>
            </div>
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
                  <div style="background:var(--n-color-background,#f4f5f7);border:1px solid var(--n-color-border,#d5d9de);border-radius:8px;padding:9px;display:flex;flex-direction:column;gap:8px;min-height:320px">
                    <div style="border-bottom:2px solid var(--rachel-ai);padding-bottom:6px">
                      <div class="row between">
                        <strong style="font-size:.77rem">${stg.title}</strong>
                        <nord-badge variant="${stg.id === "pa_approved" ? "success" : "highlight"}">${cards.length}</nord-badge>
                      </div>
                      <div class="muted" style="font-size:.68rem">${stg.sub}</div>
                    </div>

                    ${cards.map((c) => `
                      <div style="background:var(--n-color-surface,#fff);border:1px solid var(--n-color-border,#d5d9de);border-radius:7px;padding:9px;font-size:.74rem;display:flex;flex-direction:column;gap:5px;box-shadow:0 2px 5px rgba(0,0,0,.04)">
                        <div class="row between">
                          <strong style="font-size:.82rem">${c.client}</strong>
                          <span class="muted tnum" style="font-size:.68rem">MID ${c.mid}</span>
                        </div>
                        <div class="muted" style="font-size:.7rem"><strong>Referral:</strong> ${c.referralSource}</div>
                        <div style="font-size:.7rem">
                          <span style="display:block"><strong>271 Ins:</strong> <span style="color:var(--clock-ok)">${c.insuranceStatus}</span></span>
                          <span style="display:block"><strong>RN PCST:</strong> ${c.rnAssessment}</span>
                          <span style="display:block"><strong>30d MD F2F:</strong> <span style="color:${c.f2fStatus.includes("URGENT") ? "var(--clock-crit)" : "inherit"}">${c.f2fStatus}</span></span>
                          <span style="display:block"><strong>ROI / EHR:</strong> ${c.roiStatus}</span>
                          <span style="display:block"><strong>PA / Units:</strong> <strong class="tnum" style="color:var(--rachel-ai)">${c.paNumber} (${c.hoursAuthorized})</strong></span>
                        </div>
                        <div style="font-size:.69rem;padding:4px 6px;border-radius:4px;background:var(--rachel-ai-bg);color:var(--rachel-ai)">
                          <strong>Next:</strong> ${c.nextAction}
                        </div>
                        <div class="row" style="flex-wrap:wrap;gap:4px;margin-top:3px">
                          ${stgIdx < KANBAN_STAGES.length - 1 ? `
                            <nord-button size="s" variant="primary" data-kanban-advance="${c.id}">
                              ${stgIdx === KANBAN_STAGES.length - 2 ? "Approve PA + SMS →" : "Advance Stage →"}
                            </nord-button>
                          ` : `
                            <nord-button size="s" data-kanban-notify="${c.id}">${icon("send")}&nbsp;Re-Send Client/PCW SMS</nord-button>
                          `}
                          <nord-button size="s" data-kanban-ehr="${c.clientId || "c-arthur"}">EHR/CRM</nord-button>
                          <nord-button size="s" data-kanban-pdf="${c.clientId || "c-arthur"}">Auto-Fill PDF</nord-button>
                        </div>
                      </div>
                    `).join("")}
                  </div>
                `;
              }).join("")}
            </div>
          </nord-card>

          <!-- Modular Configurable Office Pods -->
          <div style="display:grid;grid-template-columns:repeat(${isMobileParity ? 1 : 12},minmax(0,1fr));gap:12px">
            ${enabledMods.map((mod) => renderAgencyModPod(mod, s, isMobileParity)).join("")}
          </div>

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
    const selectedClient = s.ehrCrmRecords[wiz.selectedClientId] || s.ehrCrmRecords["c-arthur"];
    const clientEntries = Object.values(s.ehrCrmRecords);

    // Compute live hours & units from selected answers
    let bonusHrs = 0;
    TURBOTAX_QUESTIONS.forEach((q) => {
      const ans = wiz.answers[q.id];
      const opt = q.options.find((o) => o.value === ans) || q.options[0];
      if (opt) bonusHrs += opt.bonusHours;
    });
    const maxHours = +(wiz.baselineHours + bonusHrs).toFixed(1);
    const maxUnits = Math.round(maxHours * 4);

    container.innerHTML = `
      <div style="${wrapStyle}">
        <nord-stack gap="m">
          <nord-card padding="m">
            <div class="row between" style="flex-wrap:wrap;gap:10px">
              <div>
                <span class="badge-ai">${icon("spark")} Nurse Rachel "TurboTax-Style" Care Maximizer &amp; Dynamic PDF Auto-Filler</span>
                <h2 style="margin:4px 0 2px;font-size:${isMobileParity ? "1.05rem" : "1.22rem"}">
                  Guided Clinical Q&amp;A · Automatic Nurse Note Summarizer · Zero-Admin PDF AcroForm Auto-Fill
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

          <!-- Live Care Hours & Revenue Maximizer Meter -->
          <nord-card padding="m">
            <div class="row between" style="flex-wrap:wrap;gap:10px;margin-bottom:8px">
              <div>
                <strong style="font-size:.9rem">Live ForwardHealth PCST Care Allocation Maximizer (${selectedClient.name})</strong>
                <div class="muted" style="font-size:.75rem">Every clinical risk factor captured below adds statutorily justified minutes on DHS Form F-11133 &amp; PA/RF F-11018</div>
              </div>
              <div class="row" style="gap:8px;flex-wrap:wrap">
                <nord-badge>Baseline: ${wiz.baselineHours.toFixed(1)} hrs/wk (88 u)</nord-badge>
                <nord-badge variant="highlight">TurboTax AI Bonus: +${bonusHrs.toFixed(1)} hrs/wk</nord-badge>
                <nord-badge variant="success">Maximized Total: ${maxHours} hrs/wk (${maxUnits} Units/wk · T1019)</nord-badge>
              </div>
            </div>
            <div style="height:12px;background:var(--n-color-background,#e5e8eb);border-radius:999px;overflow:hidden;display:flex">
              <div style="width:${Math.min(100, (wiz.baselineHours / 45) * 100)}%;background:#64748b" title="Baseline Hours"></div>
              <div style="width:${Math.min(100, (bonusHrs / 45) * 100)}%;background:var(--rachel-ai)" title="TurboTax AI Justified Add-On Hours"></div>
            </div>
          </nord-card>

          <div class="grid ${isMobileParity ? "cols-1" : "cols-2"}">
            <!-- Left Column: TurboTax Guided Clinical Interview + Nurse Note Summarizer -->
            <nord-card padding="m">
              <div class="row between" style="margin-bottom:8px">
                <span class="badge-ai">${icon("check")} Step 1 · TurboTax-Style Clinical Care Maximizer Interview</span>
                <nord-badge variant="highlight">4 Statutory Prompts</nord-badge>
              </div>

              <div style="display:flex;flex-direction:column;gap:10px">
                ${TURBOTAX_QUESTIONS.map((q, idx) => {
                  const currentVal = wiz.answers[q.id];
                  return `
                    <div style="padding:10px;border:1px solid var(--n-color-border,#d5d9de);border-radius:8px;background:var(--n-color-background,#f4f5f7)">
                      <div style="font-size:.7rem;font-weight:700;color:var(--rachel-ai);text-transform:uppercase">${idx + 1}. ${q.category}</div>
                      <strong style="font-size:.82rem;display:block;margin:2px 0 4px">${q.question}</strong>
                      <div class="muted" style="font-size:.71rem;margin-bottom:6px">💡 <em>${q.statuteHint}</em></div>
                      <select class="nr-input" data-tt-question="${q.id}" style="font-size:.76rem;font-weight:600">
                        ${q.options.map((opt) => `
                          <option value="${opt.value}" ${opt.value === currentVal ? "selected" : ""}>
                            ${opt.label}
                          </option>
                        `).join("")}
                      </select>
                    </div>
                  `;
                }).join("")}
              </div>

              <!-- Raw Nurse Notes -> AI Medical Necessity Summarizer -->
              <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--n-color-border,#d5d9de)">
                <div class="row between" style="margin-bottom:6px">
                  <strong style="font-size:.84rem">Step 2 · Nurse Rachel Bedside Note Summarizer</strong>
                  <nord-button size="s" variant="primary" id="nr-summarize-notes-btn">${icon("spark")}&nbsp;Summarize Notes + Sync Justification</nord-button>
                </div>
                <label style="font-size:.72rem;font-weight:600;display:block;margin-bottom:3px">Raw Field RN / Bedside Notes (Editable):</label>
                <textarea id="nr-raw-nurse-note" class="nr-input" rows="3" style="font-size:.75rem;margin-bottom:8px">${selectedClient.rawNurseNotes}</textarea>
                <label style="font-size:.72rem;font-weight:600;display:block;margin-bottom:3px;color:var(--rachel-ai)">AI-Generated DHS 107.112 Medical Necessity Summary (Auto-Fills Box 24 of PA/RF &amp; Box 18A of CMS-485):</label>
                <div style="padding:9px;border-radius:6px;background:var(--rachel-ai-bg);border:1px solid var(--n-color-border,#cbd5e1);font-size:.76rem;line-height:1.4">
                  ${selectedClient.aiSummarizedNote}
                </div>
              </div>
            </nord-card>

            <!-- Right Column: Dynamic PDF AcroForm Auto-Fill Preview & E-Sign / EHR Save -->
            <nord-card padding="m">
              <div class="row between" style="flex-wrap:wrap;gap:6px;margin-bottom:8px">
                <span class="badge-ai">${icon("doc")} Step 3 · Dynamic PDF Auto-Filler (From Integrated EHR/CRM)</span>
                <nord-badge variant="success">AcroForm Engine Ready</nord-badge>
              </div>

              <!-- Document Selector Pills -->
              <div class="row" style="flex-wrap:wrap;gap:5px;margin-bottom:10px">
                ${["PA/RF F-11018", "CMS-485 Plan of Care", "WI PCST F-11133", "HIPAA ROI (F-82009)", "Client Rights F-11049"].map((docName) => `
                  <button type="button" class="nr-sso-trigger-pill" data-pdf-template="${docName}" style="${activePdfTemplateId === docName ? "background:var(--rachel-ai);color:#fff" : ""}">
                    ${icon("doc")} ${docName}
                  </button>
                `).join("")}
              </div>

              <!-- Live Auto-Filled PDF Document Preview Sheet -->
              <div style="border:2px solid #334155;border-radius:8px;padding:12px;background:var(--n-color-surface,#fff);font-size:.75rem;display:flex;flex-direction:column;gap:8px">
                <div class="row between" style="border-bottom:2px solid #1e293b;padding-bottom:6px">
                  <div>
                    <div style="font-size:.66rem;text-transform:uppercase;letter-spacing:.05em;color:#64748b;font-weight:700">State of Wisconsin DHS / CMS Official AcroForm Preview</div>
                    <strong style="font-size:.92rem">${activePdfTemplateId} — Auto-Filled from EHR/CRM</strong>
                  </div>
                  <nord-badge variant="success">AUTO-FILLED</nord-badge>
                </div>

                <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;background:var(--n-color-background,#f8fafc);padding:8px;border-radius:6px">
                  <div><strong>Member Name:</strong> ${selectedClient.name}</div>
                  <div><strong>ForwardHealth MID:</strong> <code class="tnum">${selectedClient.mid}</code></div>
                  <div><strong>DOB / Program:</strong> ${selectedClient.dob} · ${selectedClient.program}</div>
                  <div><strong>Billing Provider NPI:</strong> <code class="tnum">${agency.npi}</code></div>
                  <div><strong>Ordering Physician:</strong> ${selectedClient.pcp}</div>
                  <div><strong>30-Day MD F2F Date:</strong> ${selectedClient.f2fDate} (${selectedClient.f2fStatus})</div>
                </div>

                <div>
                  <strong>ICD-10 Diagnoses (From EHR Chart):</strong>
                  <div class="row" style="flex-wrap:wrap;gap:4px;margin-top:3px">
                    ${selectedClient.diagnoses.map((d) => `<nord-badge>${d.code} — ${d.desc}</nord-badge>`).join("")}
                  </div>
                </div>

                <div>
                  <strong>High-Risk Medications &amp; Clinical Modifiers (From e-MAR):</strong>
                  <div class="muted" style="margin-top:2px">
                    ${selectedClient.medications.map((m) => `${m.name} (${m.schedule})`).join(" · ")}
                  </div>
                </div>

                <div style="padding:8px;border:1px dashed var(--rachel-ai);border-radius:6px;background:var(--rachel-ai-bg)">
                  <div class="row between">
                    <strong>Requested Personal Care Allocation (T1019):</strong>
                    <strong class="tnum" style="color:var(--rachel-ai)">${maxHours} hrs/wk (${maxUnits} units/wk)</strong>
                  </div>
                  <div style="margin-top:4px;font-size:.73rem;line-height:1.35">
                    <strong>Box 24 / 18A Medical Necessity Justification:</strong> ${selectedClient.aiSummarizedNote}
                  </div>
                </div>

                <div class="row between" style="padding-top:6px;border-top:1px solid var(--n-color-border,#d5d9de);font-size:.71rem">
                  <span><strong>RN Preparer Signature:</strong> ${user.name} (${user.did.slice(0, 22)}…)</span>
                  <span class="tnum">SHA-256: 0x${selectedClient.mid.slice(-4)}9f4c…e81a</span>
                </div>
              </div>

              <!-- 1-Click Auto-Fill All & Dispatch Actions -->
              <div class="row" style="flex-wrap:wrap;gap:6px;margin-top:10px">
                <nord-button size="s" variant="primary" id="nr-autofill-save-ehr-btn">
                  ${icon("shield")}&nbsp;Auto-Fill &amp; Save ${activePdfTemplateId} to Client EHR Vault
                </nord-button>
                <nord-button size="s" id="nr-autofill-send-esign-btn">
                  ${icon("send")}&nbsp;Send ${activePdfTemplateId} for E-Sig + SMS Alert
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
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:.76rem;padding:10px;border-radius:6px;background:var(--n-color-background,#f4f5f7);margin-bottom:10px">
                <div><strong>ForwardHealth MID:</strong> <code class="tnum">${rec.mid}</code></div>
                <div><strong>Program / Payer:</strong> ${rec.program}</div>
                <div><strong>X12 270/271 Verified:</strong> <span class="tnum" style="color:var(--clock-ok)">${rec.payer271Verified}</span></div>
                <div><strong>Referral Source:</strong> ${rec.referralSource}</div>
                <div><strong>Address:</strong> ${rec.address}</div>
                <div><strong>Client / Family Phone:</strong> <span class="tnum">${rec.phone}</span></div>
                <div><strong>Guardian / POA:</strong> ${rec.guardian}</div>
                <div><strong>Assigned PCW:</strong> <strong>${rec.assignedPcw}</strong> (${rec.pcwPhone})</div>
                <div><strong>Ordering Physician:</strong> ${rec.pcp} (${rec.pcpFax})</div>
                <div><strong>30-Day MD F2F Visit:</strong> <strong style="color:var(--rachel-ai)">${rec.f2fDate} (${rec.f2fStatus})</strong></div>
              </div>

              <strong style="font-size:.8rem;display:block;margin-bottom:4px">ICD-10-CM Clinical Diagnoses:</strong>
              <div style="display:flex;flex-direction:column;gap:4px;margin-bottom:10px">
                ${rec.diagnoses.map((d) => `
                  <div class="row between" style="padding:5px 8px;border:1px solid var(--n-color-border,#d5d9de);border-radius:5px;font-size:.75rem">
                    <span><strong class="tnum">${d.code}</strong> — ${d.desc}</span>
                    <nord-badge variant="${d.primary ? "highlight" : "default"}">${d.primary ? "Primary Dx" : "Secondary"}</nord-badge>
                  </div>
                `).join("")}
              </div>

              <strong style="font-size:.8rem;display:block;margin-bottom:4px">e-MAR Medications &amp; High-Risk Clinical Alerts:</strong>
              <div style="display:flex;flex-direction:column;gap:4px">
                ${rec.medications.map((m) => `
                  <div class="row between" style="padding:5px 8px;border:1px solid var(--n-color-border,#d5d9de);border-radius:5px;font-size:.75rem">
                    <span><strong>${m.name}</strong> · ${m.schedule}</span>
                    <nord-badge variant="${m.highRisk ? "danger" : "success"}">${m.note}</nord-badge>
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
                <div style="color:var(--rachel-ai)"><strong>Nurse Rachel AI Medical Necessity Summary:</strong> ${rec.aiSummarizedNote}</div>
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
                    </tr>
                  </thead>
                  <tbody>
                    ${rec.savedFiles.map((f) => `
                      <tr style="border-top:1px solid var(--n-color-border,#e5e8eb)">
                        <td style="padding:6px 8px"><strong>${f.title}</strong><div class="muted tnum" style="font-size:.68rem">${f.date}</div></td>
                        <td style="padding:6px 8px"><nord-badge variant="highlight">${f.type}</nord-badge></td>
                        <td style="padding:6px 8px">${f.source}<br/><nord-badge variant="success">${f.status}</nord-badge></td>
                        <td class="tnum" style="padding:6px 8px;font-weight:600">${f.hash}</td>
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
              <nord-badge variant="success">Twilio HIPAA BAA + eFax + Ed25519 E-Sign Active</nord-badge>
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
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px">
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
                      <nord-badge variant="${item.savedToEhr ? "success" : "warning"}">${item.status}</nord-badge>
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
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px">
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
                      <strong>To: ${log.to}</strong>
                      <div class="row" style="gap:4px">
                        <nord-badge variant="highlight">${log.channel}</nord-badge>
                        <nord-badge variant="success">${log.status}</nord-badge>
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
  // --------------------------------------------------------------------------
  if (tabId === "hermes-rag") {
    container.innerHTML = `
      <div style="${wrapStyle}">
        <nord-stack gap="m">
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

              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;font-size:.75rem">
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
                <nord-button size="s" data-test-policy="deny-rx">Simulate Scope Violation: write_prescription (OPA Deny)</nord-button>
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
                    ${m.citations ? `<div class="row" style="flex-wrap:wrap;gap:4px;margin-top:6px">${m.citations.map((c) => `<nord-badge variant="highlight">${c}</nord-badge>`).join("")}</div>` : ""}
                  </div>
                `).join("")}
              </div>

              <form id="nr-rag-form" class="row" style="gap:6px;margin-top:8px">
                <input class="nr-input" id="nr-rag-input" placeholder="Ask about DHS 105.17, DHS 107.112, ForwardHealth PA-RF, MAPP, or Sandata EVV..." required />
                <nord-button type="submit" variant="primary">${icon("send")}&nbsp;Ask RAG</nord-button>
              </form>
            </nord-card>
          </div>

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

  const custBtn = container.querySelector("#nr-toggle-customizer");
  const custBox = container.querySelector("#nr-module-customizer");
  if (custBtn && custBox) custBtn.onclick = () => { custBox.hidden = !custBox.hidden; };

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
          client: name,
          mid,
          stage: "referral",
          referralSource: source,
          referralDate: today,
          insuranceStatus: "271 Verified: Title XIX Active ($0 Copay)",
          rnAssessment: "Initial RN PCST F-11133 Scheduled",
          f2fStatus: `Pending (<30d window with ${pcp})`,
          roiStatus: `HIPAA ROI queued for ${pcp}`,
          paNumber: "Pending PA/RF",
          hoursAuthorized: "TBD (Run TurboTax Wizard)",
          assignedRn: "Patricia Nolan, RN",
          assignedPcw: "Pending Match",
          nextAction: "Advance to ForwardHealth 271 & Initial RN Assessment",
        });
        st.ehrCrmRecords[newClientId] = {
          clientId: newClientId,
          name,
          dob: "1951-06-18",
          mid,
          program: "Title XIX Fee-for-Service (T1019)",
          payer271Verified: `${today} (Active · $0 Copay)`,
          address: "Milwaukee County, WI",
          phone: "+1 (414) 555-0199",
          guardian: "Self / Family Portal",
          pcp,
          pcpFax: "(414) 555-0177",
          f2fDate: "Scheduled within 30 days",
          f2fStatus: "Pending Physician Encounter (ACA § 6407)",
          assignedRn: "Patricia Nolan, RN, BSN",
          assignedPcw: "Dana Whitfield, PCW",
          pcwPhone: "+1 (414) 555-0148",
          crmStatus: "New Referral · 271 Verified",
          referralSource: source,
          diagnoses: [{ code: dx.split(" ")[0] || "G20.A1", desc: dx, primary: true }],
          medications: [{ name: "Pending RN Med Reconciliation", schedule: "Daily", highRisk: false, note: "Capture at Initial Assessment" }],
          vitals: { bp: "Pending", hr: "--", spo2: "--", weight: "--", temp: "--" },
          rawNurseNotes: `New referral for ${name} from ${source}. Primary Dx: ${dx}. Ordering MD: ${pcp}.`,
          aiSummarizedNote: `Initial Medical Necessity Draft (${name}, MID ${mid}): Referred via ${source} for personal care worker (T1019) services under ${pcp}.`,
          savedFiles: [
            {
              id: "ef-" + Date.now().toString().slice(-4),
              title: `Referral Packet & X12 271 Eligibility (${source})`,
              type: "Referral / 271",
              date: today,
              source: source,
              status: "Saved in EHR",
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

  const presetSel = container.querySelector("#nr-preset-select");
  if (presetSel) {
    presetSel.onchange = (e) => {
      const preset = e.target.value;
      updateOSState((st) => {
        st.desktopConfig.preset = preset;
        st.desktopConfig.modules.forEach((m) => {
          if (preset === "billing-revenue") {
            m.enabled = ["mod-revenue-837p", "mod-sandata-evv", "mod-census-60d", "mod-dhs-rag"].includes(m.id);
          } else if (preset === "intake-dispatch") {
            m.enabled = ["mod-census-60d", "mod-sandata-evv", "mod-adt-hospital", "mod-hermes-harness"].includes(m.id);
          } else {
            m.enabled = true;
          }
        });
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  }

  container.querySelectorAll("[data-mod-toggle]").forEach((cb) => {
    cb.onchange = () => {
      const idx = parseInt(cb.getAttribute("data-mod-toggle"), 10);
      updateOSState((st) => { st.desktopConfig.modules[idx].enabled = cb.checked; });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  });

  container.querySelectorAll("[data-mod-span]").forEach((b) => {
    b.onclick = (e) => {
      e.preventDefault();
      const idx = parseInt(b.getAttribute("data-mod-span"), 10);
      updateOSState((st) => {
        st.desktopConfig.modules[idx].span = st.desktopConfig.modules[idx].span === 12 ? 6 : 12;
      });
      renderAgencyWorkspace(container, tabId, callbacks);
    };
  });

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

  container.querySelectorAll("[data-switch-tab]").forEach((btn) => {
    btn.onclick = () => callbacks.onSwitchTab && callbacks.onSwitchTab(btn.getAttribute("data-switch-tab"));
  });
}

function wireTurboTaxAndPdfHandlers(container, tabId, callbacks, surfaceKey, selectedClient, maxHours, maxUnits) {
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
      const val = sel.value;
      updateOSState((st) => {
        st.turboTaxWizard.answers[qId] = val;
        // Recompute maximized hours
        let bonus = 0;
        TURBOTAX_QUESTIONS.forEach((q) => {
          const opt = q.options.find((o) => o.value === st.turboTaxWizard.answers[q.id]) || q.options[0];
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

function renderAgencyModPod(mod, s, isMobileParity = false) {
  const style = isMobileParity ? "grid-column: span 1;" : `grid-column: span ${mod.span || 6};`;
  if (mod.id === "mod-census-60d") {
    return `
      <nord-card padding="m" style="${style}">
        <div class="row between" style="margin-bottom:8px">
          <strong>${mod.title}</strong>
          <nord-badge variant="warning">Wis. Admin. Code § DHS 105.17</nord-badge>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:.78rem">
          <thead><tr style="text-align:left;border-bottom:1px solid var(--n-color-border,#d5d9de)"><th>Client</th><th>Form</th><th>Expires</th><th>Status</th></tr></thead>
          <tbody>
            ${authorizations.map((a) => `
              <tr style="border-bottom:1px solid var(--n-color-border,#e5e8eb)">
                <td style="padding:6px 4px"><strong>${clientName(a.clientId)}</strong></td>
                <td style="padding:6px 4px">${a.form}</td>
                <td class="tnum" style="padding:6px 4px">${a.expires}</td>
                <td style="padding:6px 4px"><nord-badge variant="${a.state === "crit" ? "danger" : a.state === "warn" ? "warning" : "success"}">${a.daysLeft}d left</nord-badge></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </nord-card>
    `;
  }
  if (mod.id === "mod-hermes-harness") {
    return `
      <nord-card padding="m" style="${style}">
        <div class="row between" style="margin-bottom:8px">
          <strong>${mod.title}</strong>
          <nord-badge variant="success">AIS ${s.aisScore.toFixed(2)} (${s.aisZone})</nord-badge>
        </div>
        <p class="muted" style="margin:0 0 8px;font-size:.76rem">
          Forked from Hermes (<code class="tnum">${s.hermes.forkVersion}</code>) · PHI De-ID Tokenizer (${s.phiTokensScrubbed} tokens scrubbed) · BAA Enclave Locked.
        </p>
        <div style="font-size:.75rem;display:flex;flex-direction:column;gap:5px">
          ${s.hermes.receipts.slice(0, 3).map((r) => `
            <div style="padding:5px 8px;border-radius:5px;background:var(--n-color-background,#f4f5f7);display:flex;justify-content:space-between;gap:8px">
              <span><strong class="tnum">${r.id}</strong> [${r.app}] ${r.detail}</span>
              <nord-badge variant="${r.status === "PERMITTED" ? "success" : "danger"}">${r.status}</nord-badge>
            </div>
          `).join("")}
        </div>
      </nord-card>
    `;
  }
  if (mod.id === "mod-sandata-evv") {
    return `
      <nord-card padding="m" style="${style}">
        <div class="row between" style="margin-bottom:8px">
          <strong>${mod.title}</strong>
          <nord-badge variant="success">Sandata v3.4 Live</nord-badge>
        </div>
        <div style="font-size:.76rem;margin-bottom:8px">
          <strong>Active Shift (Arthur Kowalski · PCW Dana Whitfield):</strong> Clocked in <span class="tnum">${s.pcwPortal.clockInTime}</span> ·
          Units: <strong class="tnum">${s.pcwPortal.billableUnits} u (T1019)</strong> ·
          Geofence: <nord-badge variant="${s.pcwPortal.geofenceResolved ? "success" : "warning"}">${s.pcwPortal.geofenceResolved ? "Verified via Kiosk BLE (18 ft)" : "64 ft Drift"}</nord-badge>
        </div>
        <div class="muted" style="font-size:.73rem">
          <strong>Latest Local AI ADL Narrative (Rachel-Micro 1.8B):</strong>
          "${s.pcwPortal.localAgentAdls.find((a) => a.completed)?.generatedVariance || "In progress..."}"
        </div>
      </nord-card>
    `;
  }
  if (mod.id === "mod-dhs-rag") {
    const lastAns = [...s.ragChat].reverse().find((m) => m.role === "assistant");
    return `
      <nord-card padding="m" style="${style}">
        <div class="row between" style="margin-bottom:8px">
          <strong>${mod.title}</strong>
          <span class="badge-ai">${icon("spark")} Statutory RAG</span>
        </div>
        <div style="font-size:.76rem;line-height:1.4;max-height:95px;overflow:auto;padding:6px 8px;background:var(--n-color-background,#f4f5f7);border-radius:6px">
          ${(lastAns ? lastAns.text : "").slice(0, 260)}...
        </div>
      </nord-card>
    `;
  }
  if (mod.id === "mod-adt-hospital") {
    return `
      <nord-card padding="m" style="${style}">
        <div class="row between" style="margin-bottom:8px">
          <strong>${mod.title}</strong>
          <nord-badge variant="highlight">${s.clientPortal.reportedEvents.length} Client Updates</nord-badge>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;font-size:.76rem">
          ${s.clientPortal.reportedEvents.slice(0, 3).map((ev) => `
            <div style="padding:6px 8px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px">
              <div class="row between"><strong>${ev.type} (${ev.date})</strong><nord-badge variant="warning">${ev.adtStatus}</nord-badge></div>
              <div class="muted" style="margin-top:2px">${ev.detail}</div>
            </div>
          `).join("")}
        </div>
      </nord-card>
    `;
  }
  return `
    <nord-card padding="m" style="${style}">
      <div class="row between" style="margin-bottom:8px">
        <strong>${mod.title}</strong>
        <nord-badge variant="danger">$2,856.00 Protected</nord-badge>
      </div>
      <div style="font-size:.76rem">
        Arthur Kowalski's 12-line 837P batch (<strong class="tnum">$2,856.00</strong>) held at Day 61 to prevent recoupment; emergency telehealth waiver active.
        Client PA-RF F-11018 E-Signature status:
        <nord-badge variant="${s.clientPortal.consents[0].signed ? "success" : "warning"}">
          ${s.clientPortal.consents[0].signed ? "Signed by Client/Guardian (" + s.clientPortal.consents[0].hash + ")" : "Awaiting Client Signature"}
        </nord-badge>
      </div>
    </nord-card>
  `;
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
                    <td style="padding:6px">${c.payer}</td>
                    <td class="tnum" style="padding:6px">${c.units} u</td>
                    <td class="tnum" style="padding:6px;font-weight:700">${money(c.amount)}</td>
                    <td style="padding:6px"><nord-badge variant="${c.state === "held" ? "danger" : "success"}">${c.status} (${c.gate})</nord-badge></td>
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
}

/* ==========================================================================
 * 2. RN COMPANION FIELD MOBILE APP WORKSPACES
 * ========================================================================== */
export function renderRNMobileWorkspace(container, tabId, callbacks) {
  const s = getOSState();
  const user = s.auth.rn;

  if (tabId === "route-map") {
    container.innerHTML = `
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
        <div class="row between">
          <div>
            <span class="badge-ai">${icon("route")} RN Field Route · 5 Visits</span>
            <h2 style="margin:3px 0 0;font-size:1.1rem">${user.name}</h2>
          </div>
          <nord-button size="s" id="nr-rn-sso-btn">${icon("google")}&nbsp;RN SSO</nord-button>
        </div>

        ${s.clientPortal.videoCallRequests.length ? `
          <nord-banner variant="danger">
            <strong>Incoming Client Telehealth Request:</strong> ${s.clientPortal.videoCallRequests[0].client} requested a
            <strong>${s.clientPortal.videoCallRequests[0].mode}</strong> (${s.clientPortal.videoCallRequests[0].reason}).
          </nord-banner>
        ` : ""}

        <nord-banner variant="highlight">
          Rachel sequenced today's 5 visits by drive time and pulled <strong>Arthur Kowalski</strong> to Stop #1 due to Day-59 supervisory deadline &amp; morning geofence alert.
        </nord-banner>

        ${s.rnEcosystem.tasks.map((t, i) => `
          <nord-card padding="m">
            <div class="row between">
              <strong>${i + 1}. ${t.client}</strong>
              <nord-badge variant="${t.sealed ? "success" : i === 0 ? "danger" : "highlight"}">${t.sealed ? "Sealed & Synced" : t.status}</nord-badge>
            </div>
            <div class="muted" style="font-size:.75rem;margin-top:3px">${t.type} · ${t.form} · Due: <strong>${t.due}</strong></div>
            <div class="row" style="gap:6px;margin-top:8px">
              <nord-button size="s" variant="primary" data-rn-goto="ambient-scribe">${icon("mic")}&nbsp;Start Ambient Scribe</nord-button>
              <nord-button size="s" data-rn-goto="assessments-renewals">${icon("check")}&nbsp;Open ${t.type}</nord-button>
            </div>
          </nord-card>
        `).join("")}

        ${renderTabScreenGallery("rn", tabId, callbacks.onOpenMock)}
      </div>
    `;
  } else if (tabId === "assessments-renewals") {
    container.innerHTML = `
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
        <div>
          <span class="badge-ai">${icon("check")} Zero-Burden Nurse Visit Ecosystem</span>
          <h2 style="margin:3px 0 2px;font-size:1.1rem">Initial Assessments, 60-Day &amp; Yearly Renewals</h2>
          <p class="muted" style="margin:0;font-size:.75rem">Digitizes WI PCST F-11133, DHS 105.17 60-Day Supervision, and F-00366 / PA-RF Yearly Renewals in 1 tap.</p>
        </div>

        ${s.rnEcosystem.tasks.map((t, idx) => `
          <nord-card padding="m">
            <div class="row between">
              <div>
                <div style="font-size:.7rem;text-transform:uppercase;color:var(--rachel-ai);font-weight:700">${t.type}</div>
                <strong style="font-size:.92rem">${t.client} — ${t.form}</strong>
              </div>
              <nord-badge variant="${t.sealed ? "success" : "warning"}">${t.sealed ? "Ed25519 Sealed" : t.due}</nord-badge>
            </div>
            <div style="font-size:.76rem;margin:6px 0" class="muted">
              Auto-populated from longitudinal EHR vitals, PCW ADL variance logs, and X12 271 eligibility.
            </div>
            <nord-button size="s" variant="${t.sealed ? "default" : "primary"}" data-seal-task="${idx}" expand>
              ${icon("shield")}&nbsp;${t.sealed ? "Completed & Synced to Agency OS" : `Digitally Sign & Seal ${t.type} (Ed25519)`}
            </nord-button>
          </nord-card>
        `).join("")}

        ${renderTabScreenGallery("rn", tabId, callbacks.onOpenMock)}
      </div>
    `;
  } else if (tabId === "ambient-scribe") {
    const d = s.rnEcosystem.scribeDraft;
    container.innerHTML = `
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
        <div class="row between">
          <div>
            <span class="badge-ai">${icon("mic")} 4-Forms-in-1 Whisper Ambient Scribe</span>
            <h2 style="margin:3px 0 0;font-size:1.1rem">${d.client}</h2>
          </div>
          <nord-badge variant="danger">LIVE MIC</nord-badge>
        </div>

        <nord-card padding="m">
          <strong style="font-size:.78rem">Ambient Clinical Dictation Transcript:</strong>
          <p class="muted" style="margin:4px 0 0;font-size:.76rem;line-height:1.4">"${d.transcript}"</p>
        </nord-card>

        <nord-card padding="m">
          <div class="row between" style="margin-bottom:6px">
            <strong style="font-size:.82rem">Simultaneously Auto-Filled 4 Statutory Forms:</strong>
            <nord-badge variant="highlight">Zero Manual Typing</nord-badge>
          </div>
          <div style="font-size:.76rem;display:flex;flex-direction:column;gap:6px">
            <div><strong>1. Nursing SOAP Note:</strong> S: ${d.soap.s} | O: ${d.soap.o}</div>
            <div><strong>2. WI PCST Form F-11133:</strong> Bathing (Score 2), Dressing (Score 2), Transfer (Score 3) → 160 units/wk T1019.</div>
            <div><strong>3. ForwardHealth PA/RF F-11018:</strong> Medical necessity narrative synthesized under Wis. Admin. Code § DHS 107.112.</div>
            <div><strong>4. DHS 105.17(2)(b) PCW Competency Co-Sign:</strong> Dana Whitfield observed &amp; verified competent.</div>
          </div>
          ${d.sealedHash ? `<nord-banner variant="success" style="margin-top:8px">Sealed with Ed25519 Signature <code>${d.sealedHash}</code> &amp; synced to Agency Desktop OS!</nord-banner>` : ""}
          <nord-button variant="primary" expand style="margin-top:8px" id="nr-rn-seal-4forms">
            ${icon("shield")}&nbsp;${d.sealedHash ? "Re-Seal & Broadcast to Agency OS" : "1-Tap Seal All 4 Forms + Reset 60-Day Clock"}
          </nord-button>
        </nord-card>

        ${renderTabScreenGallery("rn", tabId, callbacks.onOpenMock)}
      </div>
    `;
  } else if (tabId === "client-contact") {
    container.innerHTML = `
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
        <div>
          <span class="badge-ai">${icon("phone")} All Nurse Contact with Clients</span>
          <h2 style="margin:3px 0 2px;font-size:1.1rem">Telehealth, Triage, Post-Hospital &amp; MD eFax</h2>
        </div>

        <nord-card padding="m">
          <strong style="font-size:.82rem;display:block;margin-bottom:6px">Log New Nurse-Client Contact (Auto-Syncs to EHR &amp; Client Portal):</strong>
          <form id="nr-rn-contact-form" style="display:flex;flex-direction:column;gap:8px">
            <select class="nr-input" name="client">
              <option value="Arthur Kowalski">Client: Arthur Kowalski (40h/wk Title XIX)</option>
              <option value="Eleanor Jenkins">Client: Eleanor Jenkins (Title XIX PCS)</option>
              <option value="Maria Delgado">Client: Maria Delgado (Initial Intake)</option>
            </select>
            <select class="nr-input" name="channel">
              <option value="WebRTC Video Supervisory Consult">WebRTC Video Supervisory Consult (DHS 105.17)</option>
              <option value="RN Telephone Clinical Triage">RN Telephone Clinical Triage</option>
              <option value="30-Day Post-Hospital Transition Check">30-Day Post-Hospital Transition Check</option>
              <option value="In-Home Bedside Assessment">In-Home Bedside Assessment</option>
            </select>
            <input class="nr-input" name="summary" placeholder="Clinical contact summary (e.g., Reviewed Eliquis precautions & wound healing)..." required />
            <nord-button type="submit" variant="primary" expand>${icon("check")}&nbsp;Log Nurse Contact &amp; Seal to EHR</nord-button>
          </form>
        </nord-card>

        <nord-card padding="m">
          <strong style="font-size:.82rem;display:block;margin-bottom:6px">Recent Nurse Contact Ledger:</strong>
          <div style="display:flex;flex-direction:column;gap:6px;font-size:.76rem">
            ${s.rnEcosystem.clientContacts.map((c) => `
              <div style="padding:7px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px">
                <div class="row between"><strong>${c.client} · ${c.channel}</strong><span class="muted tnum">${c.time}</span></div>
                <div class="muted" style="margin-top:2px">${c.summary}</div>
              </div>
            `).join("")}
          </div>
        </nord-card>

        ${renderTabScreenGallery("rn", tabId, callbacks.onOpenMock)}
      </div>
    `;
  } else {
    container.innerHTML = `
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
        <nord-card padding="m">
          <span class="badge-ai">${icon("shield")} RN Field SSO &amp; Cryptographic Identity</span>
          <h3 style="margin:4px 0 2px;font-size:1rem">${user.name}</h3>
          <p class="muted" style="margin:0 0 8px;font-size:.76rem">${user.credential} · ${user.did}</p>
          <nord-button variant="primary" expand id="nr-rn-open-sso2">${icon("google")}&nbsp;Manage RN Google OAuth / Switch or Create Account</nord-button>
        </nord-card>
        ${renderTabScreenGallery("rn", "route-map", callbacks.onOpenMock)}
        ${renderTabScreenGallery("rn", "assessments-renewals", callbacks.onOpenMock)}
        ${renderTabScreenGallery("rn", "ambient-scribe", callbacks.onOpenMock)}
        ${renderTabScreenGallery("rn", "client-contact", callbacks.onOpenMock)}
      </div>
    `;
  }

  const ssoBtn = container.querySelector("#nr-rn-sso-btn") || container.querySelector("#nr-rn-open-sso2");
  if (ssoBtn) ssoBtn.onclick = () => openAppSSOModal("rn", () => renderRNMobileWorkspace(container, tabId, callbacks));

  container.querySelectorAll("[data-rn-goto]").forEach((b) => {
    b.onclick = () => callbacks.onSwitchTab && callbacks.onSwitchTab(b.getAttribute("data-rn-goto"));
  });

  container.querySelectorAll("[data-seal-task]").forEach((b) => {
    b.onclick = () => {
      const idx = parseInt(b.getAttribute("data-seal-task"), 10);
      updateOSState((st) => {
        st.rnEcosystem.tasks[idx].sealed = true;
        st.rnEcosystem.tasks[idx].status = "Ed25519 Sealed";
      }, {
        app: "RN Field App",
        tool: "seal_nurse_assessment",
        status: "PERMITTED",
        detail: `RN ${user.name} digitally sealed ${s.rnEcosystem.tasks[idx].type} for ${s.rnEcosystem.tasks[idx].client}.`,
      });
      renderRNMobileWorkspace(container, tabId, callbacks);
    };
  });

  const seal4Btn = container.querySelector("#nr-rn-seal-4forms");
  if (seal4Btn) {
    seal4Btn.onclick = () => {
      const sig = "SIG_RN_ED25519_" + Math.random().toString(16).slice(2, 10).toUpperCase();
      updateOSState((st) => {
        st.rnEcosystem.scribeDraft.sealedHash = sig;
        st.rnEcosystem.tasks[0].sealed = true;
      }, {
        app: "RN Field App",
        tool: "ambient_4form_seal",
        status: "PERMITTED",
        detail: `Sealed SOAP + PCST F-11133 + PA/RF F-11018 + PCW Co-Sign (${sig}); reset Arthur's 60-day clock to Day 0/60.`,
      });
      renderRNMobileWorkspace(container, tabId, callbacks);
    };
  }

  const contactForm = container.querySelector("#nr-rn-contact-form");
  if (contactForm) {
    contactForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(contactForm);
      const client = String(fd.get("client"));
      const channel = String(fd.get("channel"));
      const summary = String(fd.get("summary"));
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      updateOSState((st) => {
        st.rnEcosystem.clientContacts.unshift({ id: "cc-" + Date.now(), time: now, client, channel, summary });
        st.clientPortal.notifications.unshift({
          id: "ntf-" + Date.now(),
          time: now,
          type: "rn",
          text: `Nurse ${user.name} logged a ${channel}: "${summary}"`,
        });
      }, {
        app: "RN Field App",
        tool: "log_nurse_client_contact",
        status: "PERMITTED",
        detail: `Logged ${channel} with ${client}: ${summary}`,
      });
      renderRNMobileWorkspace(container, tabId, callbacks);
    };
  }

  wireGalleryButtons(container, callbacks.onOpenMock);
}

/* ==========================================================================
 * 3. PCW MOBILE FIELD & JOB PORTAL WORKSPACES
 * ========================================================================== */
export function renderPCWMobileWorkspace(container, tabId, callbacks) {
  const s = getOSState();
  const user = s.auth.pcw;
  const p = s.pcwPortal;

  if (tabId === "evv-clock") {
    container.innerHTML = `
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
        <div class="row between">
          <div>
            <span class="badge-ai">${icon("pin")} 21st Century Cures Act EVV</span>
            <h2 style="margin:3px 0 0;font-size:1.08rem">Arthur Kowalski (40h/wk T1019)</h2>
          </div>
          <nord-button size="s" id="nr-pcw-sso-btn">${icon("google")}&nbsp;PCW SSO</nord-button>
        </div>

        <!-- Clock In / Clock Out & 8-Minute Rule Card -->
        <nord-card padding="m">
          <div class="row between" style="margin-bottom:6px">
            <div>
              <div class="muted" style="font-size:.72rem">EVV Shift Status (${user.name})</div>
              <div class="tnum" style="font-size:1.5rem;font-weight:700;color:${p.clockedIn ? "var(--clock-ok)" : "var(--clock-warn)"}">
                ${p.clockedIn ? `CLOCKED IN (${p.clockInTime})` : "CLOCKED OUT"}
              </div>
            </div>
            <div style="text-align:right">
              <div class="muted" style="font-size:.72rem">T1019 Units (8-Min Rule)</div>
              <div class="tnum" style="font-size:1.5rem;font-weight:700">${p.billableUnits} u (${p.elapsedMinutes}m)</div>
            </div>
          </div>
          <div class="muted" style="font-size:.74rem;margin-bottom:8px">
            Location: <strong>${p.geofenceResolved ? "18 ft · In-Home Kiosk BLE Ed25519 Verified" : "64 ft High-Rise GPS Drift"}</strong> · Sandata Alt-EVV v3.4
          </div>
          <div class="row" style="gap:6px">
            <nord-button variant="${p.clockedIn ? "danger" : "primary"}" expand id="nr-pcw-clock-btn">
              ${icon("clock")}&nbsp;${p.clockedIn ? "Clock Out & Transmit Sandata Alt-EVV v3.4" : "Clock In (Verify Cures Act 6 Elements)"}
            </nord-button>
          </div>
        </nord-card>

        <!-- Shift Messages & Handoff Banner -->
        <nord-card padding="m">
          <div class="row between" style="margin-bottom:6px">
            <strong style="font-size:.82rem">Shift Messages &amp; RN Clinical Handoffs</strong>
            <nord-badge variant="highlight">${p.shiftMessages.length} Active</nord-badge>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;font-size:.76rem">
            ${p.shiftMessages.map((m) => `
              <div style="padding:7px;border-left:3px solid ${m.priority === "high" ? "var(--clock-crit)" : "var(--rachel-ai)"};background:var(--n-color-background,#f4f5f7);border-radius:4px">
                <div class="row between"><strong>${m.from}</strong><span class="muted tnum">${m.time}</span></div>
                <div style="margin-top:2px">${m.text}</div>
              </div>
            `).join("")}
          </div>
        </nord-card>

        <!-- Sandata Painpoint Fixes Built Into Handheld -->
        <nord-card padding="m">
          <div class="row between" style="margin-bottom:6px">
            <strong style="font-size:.82rem">Sandata Painpoint Eliminator (Built-In)</strong>
            <nord-badge variant="success">Zero Lost Units</nord-badge>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;font-size:.74rem">
            ${SANDATA_PAINPOINTS.map((sp) => `
              <div style="padding:6px 8px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px">
                <div class="row between"><strong>${sp.painpoint}</strong><nord-badge variant="success">${sp.status}</nord-badge></div>
                <div class="muted" style="margin-top:2px">${sp.ourSolution}</div>
              </div>
            `).join("")}
          </div>
        </nord-card>

        ${renderTabScreenGallery("pcw", tabId, callbacks.onOpenMock)}
      </div>
    `;
  } else if (tabId === "local-ai-adl") {
    const doneCount = p.localAgentAdls.filter((a) => a.completed).length;
    container.innerHTML = `
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
        <div class="row between">
          <div>
            <span class="badge-ai">${icon("cpu")} Rachel-Micro 1.8B (On-Device Local Agent)</span>
            <h2 style="margin:3px 0 0;font-size:1.08rem">Stress-Free Audit ADL Assistant (${doneCount}/${p.localAgentAdls.length})</h2>
          </div>
          <nord-badge variant="success">380 MB RAM · Local</nord-badge>
        </div>

        <nord-banner variant="highlight">
          <strong>Why Audits Are Stress-Free:</strong> Our tiny on-device agent asks you specific questions for each Care Plan ADL and introduces <strong>natural clinical variance</strong> so your shift notes are never robotic or cloned.
        </nord-banner>

        ${p.localAgentAdls.map((item, idx) => `
          <nord-card padding="m">
            <div class="row between" style="margin-bottom:4px">
              <strong style="font-size:.82rem">${item.task}</strong>
              <nord-badge variant="${item.completed ? "success" : "warning"}">${item.completed ? "ADL Checked + Variance Sealed" : "Ask PCW"}</nord-badge>
            </div>
            <div style="font-size:.78rem;font-weight:600;color:var(--rachel-ai);margin-bottom:6px">
              ${icon("spark")} Local Agent asks: "${item.question}"
            </div>
            <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:8px">
              ${item.options.map((opt, oIdx) => `
                <button type="button" class="nr-oauth-btn ${item.selectedIdx === oIdx ? "primary" : ""}" style="padding:7px 9px;font-size:.74rem" data-adl-idx="${idx}" data-opt-idx="${oIdx}">
                  <span>${item.selectedIdx === oIdx ? icon("check") : icon("mic")}</span>
                  <span>${opt}</span>
                </button>
              `).join("")}
            </div>
            ${item.generatedVariance ? `
              <div style="padding:7px 9px;border-radius:6px;background:var(--n-color-background,#f4f5f7);font-size:.74rem;border-left:3px solid var(--clock-ok)">
                <strong>Audit-Proof Natural Variance Note:</strong><br/>
                ${item.generatedVariance}
              </div>
            ` : ""}
          </nord-card>
        `).join("")}

        ${renderTabScreenGallery("pcw", tabId, callbacks.onOpenMock)}
      </div>
    `;
  } else if (tabId === "education-quizzes") {
    container.innerHTML = `
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
        <div>
          <span class="badge-ai">${icon("award")} PCW Education Videos &amp; Interactive Quizzes</span>
          <h2 style="margin:3px 0 2px;font-size:1.08rem">Caregiver Competency Academy (DHS 105.17)</h2>
          <p class="muted" style="margin:0;font-size:.75rem">Watch short clinical skill videos and pass interactive quizzes to earn CEU credits and higher-acuity shift endorsements.</p>
        </div>

        ${p.quizzes.map((qz, qIdx) => `
          <nord-card padding="m">
            <div class="row between" style="margin-bottom:4px">
              <strong style="font-size:.84rem">${qz.title}</strong>
              <nord-badge variant="${qz.passed ? "success" : "warning"}">${qz.passed ? `Passed (${qz.score})` : qz.duration}</nord-badge>
            </div>
            <div style="padding:10px;border-radius:6px;background:#0f172a;color:#fff;margin:6px 0;font-size:.75rem;display:flex;align-items:center;gap:10px">
              <span style="width:32px;height:32px;border-radius:999px;background:var(--rachel-ai);display:inline-flex;align-items:center;justify-content:center">${icon("play")}</span>
              <div>
                <strong>HD Clinical Training Video (${qz.duration})</strong>
                <div style="opacity:.8;font-size:.71rem">${qz.videoSummary}</div>
              </div>
            </div>
            <div style="font-size:.77rem;font-weight:600;margin:6px 0">Interactive Quiz: ${qz.question}</div>
            <div style="display:flex;flex-direction:column;gap:5px">
              ${qz.choices.map((ch, cIdx) => `
                <button type="button" class="nr-oauth-btn ${qz.passed && cIdx === qz.correctIdx ? "primary" : ""}" style="padding:6px 9px;font-size:.74rem" data-quiz-idx="${qIdx}" data-choice-idx="${cIdx}">
                  <span>${cIdx === qz.correctIdx && qz.passed ? icon("check") : "•"}</span>
                  <span>${ch}</span>
                </button>
              `).join("")}
            </div>
          </nord-card>
        `).join("")}
      </div>
    `;
  } else if (tabId === "hr-payroll") {
    const hr = p.hrDocs;
    container.innerHTML = `
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
        <div>
          <span class="badge-ai">${icon("idcard")} PCW Self-Service HR &amp; Payroll Vault</span>
          <h2 style="margin:3px 0 2px;font-size:1.08rem">I-9, W-2, Identity OCR, Background Check &amp; Paystubs</h2>
        </div>

        <nord-card padding="m">
          <strong style="font-size:.82rem;display:block;margin-bottom:8px">Employment &amp; Regulatory Onboarding Status (${user.name})</strong>
          <div style="display:flex;flex-direction:column;gap:7px;font-size:.76rem">
            <div style="padding:7px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px">
              <div class="row between"><strong>USCIS Form I-9 (Employment Eligibility)</strong><nord-badge variant="success">Verified</nord-badge></div>
              <div class="muted">${hr.i9Status}</div>
            </div>
            <div style="padding:7px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px">
              <div class="row between"><strong>IRS Form W-2 &amp; W-4 Tax Vault</strong><nord-badge variant="success">Download Ready</nord-badge></div>
              <div class="muted">${hr.w2Status}</div>
            </div>
            <div style="padding:7px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px">
              <div class="row between"><strong>Identity Verification (RealID OCR + Biometric)</strong><nord-badge variant="success">Verified</nord-badge></div>
              <div class="muted">${hr.idVerification}</div>
            </div>
            <div style="padding:7px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px">
              <div class="row between"><strong>WI DOJ Caregiver Background Check (BID F-82064)</strong><nord-badge variant="success">Cleared</nord-badge></div>
              <div class="muted">${hr.backgroundCheck}</div>
            </div>
          </div>
        </nord-card>

        <nord-card padding="m">
          <div class="row between" style="margin-bottom:8px">
            <strong style="font-size:.82rem">Payroll Checkstubs (EVV T1019 Reconciled)</strong>
            <nord-badge variant="highlight">Direct Deposit</nord-badge>
          </div>
          ${hr.paystubs.map((ps) => `
            <div style="padding:8px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px;margin-bottom:6px;font-size:.76rem">
              <div class="row between"><strong>${ps.period}</strong><nord-badge variant="success">${ps.status}</nord-badge></div>
              <div class="tnum" style="margin-top:4px">Hours: <strong>${ps.hours}h</strong> (${ps.units} T1019 units @ ${ps.rate}) · Gross: <strong>${ps.gross}</strong> · Net: <strong style="color:var(--clock-ok)">${ps.net}</strong></div>
            </div>
          `).join("")}
        </nord-card>

        ${renderTabScreenGallery("pcw", tabId, callbacks.onOpenMock)}
      </div>
    `;
  } else {
    container.innerHTML = `
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
        <div class="row between">
          <div>
            <span class="badge-ai">${icon("chat")} PCW Encrypted Communications &amp; SSO</span>
            <h2 style="margin:3px 0 0;font-size:1.08rem">Chat with Client/Family or Office/RN</h2>
          </div>
          <nord-button size="s" variant="primary" id="nr-pcw-sso-btn2">${icon("google")}&nbsp;SSO / Account</nord-button>
        </div>

        <nord-card padding="m">
          <div style="max-height:240px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;margin-bottom:8px">
            ${s.messages.filter((m) => m.channel === "client-pcw" || m.channel === "pcw-office").map((m) => `
              <div style="padding:7px 9px;border-radius:6px;background:var(--n-color-background,#f4f5f7);font-size:.76rem">
                <div class="row between">
                  <strong>${m.sender} <nord-badge variant="highlight">${m.channel === "client-pcw" ? "PCW ↔ Client" : "PCW ↔ Office/RN"}</nord-badge></strong>
                  <span class="muted tnum">${m.time}</span>
                </div>
                <div style="margin-top:3px">${m.text}</div>
              </div>
            `).join("")}
          </div>
          <form id="nr-pcw-msg-form" style="display:flex;flex-direction:column;gap:6px">
            <select class="nr-input" name="channel">
              <option value="client-pcw">Recipient: Client / Family Guardian (Eleanor &amp; Arthur)</option>
              <option value="pcw-office">Recipient: Supervising RN Patricia Nolan &amp; Office Staff</option>
            </select>
            <div class="row" style="gap:6px">
              <input class="nr-input" name="text" placeholder="Type HIPAA-encrypted message to client or office..." required />
              <nord-button type="submit" variant="primary">${icon("send")}&nbsp;Send</nord-button>
            </div>
          </form>
        </nord-card>

        ${renderTabScreenGallery("pcw", tabId, callbacks.onOpenMock)}
      </div>
    `;
  }

  const ssoBtn = container.querySelector("#nr-pcw-sso-btn") || container.querySelector("#nr-pcw-sso-btn2");
  if (ssoBtn) ssoBtn.onclick = () => openAppSSOModal("pcw", () => renderPCWMobileWorkspace(container, tabId, callbacks));

  const clkBtn = container.querySelector("#nr-pcw-clock-btn");
  if (clkBtn) {
    clkBtn.onclick = () => {
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      updateOSState((st) => {
        st.pcwPortal.clockedIn = !st.pcwPortal.clockedIn;
        if (st.pcwPortal.clockedIn) st.pcwPortal.clockInTime = now;
        else st.pcwPortal.billableUnits = 8;
      }, {
        app: "PCW App",
        tool: "sandata_evv_punch",
        status: "PERMITTED",
        detail: `${user.name} recorded Cures Act EVV ${p.clockedIn ? "Clock-Out" : "Clock-In"} at ${now} (Kiosk BLE verified).`,
      });
      renderPCWMobileWorkspace(container, tabId, callbacks);
    };
  }

  container.querySelectorAll("[data-adl-idx]").forEach((btn) => {
    btn.onclick = () => {
      const aIdx = parseInt(btn.getAttribute("data-adl-idx"), 10);
      const oIdx = parseInt(btn.getAttribute("data-opt-idx"), 10);
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const varianceSuffixes = [
        "Client remained comfortable throughout task; call pendant placed within easy reach and gait belt utilized per care plan.",
        "Observed skin integrity and mobility tolerance; zero shortness of breath or discomfort noted during care delivery.",
        "Encouraged client independence where safe; verified clean, hazard-free floor pathway prior to completion.",
      ];
      updateOSState((st) => {
        const adl = st.pcwPortal.localAgentAdls[aIdx];
        adl.selectedIdx = oIdx;
        adl.completed = true;
        adl.generatedVariance = `${now} — ${adl.options[oIdx]} ${varianceSuffixes[(aIdx + oIdx) % varianceSuffixes.length]}`;
      }, {
        app: "PCW App (Rachel-Micro 1.8B)",
        tool: "record_adl_observation",
        status: "PERMITTED",
        detail: `Completed ADL "${p.localAgentAdls[aIdx].task}" with natural audit-proof clinical variance.`,
      });
      renderPCWMobileWorkspace(container, tabId, callbacks);
    };
  });

  container.querySelectorAll("[data-quiz-idx]").forEach((btn) => {
    btn.onclick = () => {
      const qIdx = parseInt(btn.getAttribute("data-quiz-idx"), 10);
      const cIdx = parseInt(btn.getAttribute("data-choice-idx"), 10);
      updateOSState((st) => {
        const qz = st.pcwPortal.quizzes[qIdx];
        if (cIdx === qz.correctIdx) {
          qz.passed = true;
          qz.score = "100%";
        } else {
          alert("Let's review the clinical guideline: choose the option that follows DHS 105.17 / Cures Act safety rules!");
        }
      }, {
        app: "PCW Academy",
        tool: "complete_ceu_quiz",
        status: "PERMITTED",
        detail: `${user.name} completed interactive training quiz: ${p.quizzes[qIdx].title}.`,
      });
      renderPCWMobileWorkspace(container, tabId, callbacks);
    };
  });

  const msgForm = container.querySelector("#nr-pcw-msg-form");
  if (msgForm) {
    msgForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(msgForm);
      const channel = String(fd.get("channel"));
      const text = String(fd.get("text"));
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      updateOSState((st) => {
        st.messages.push({ id: "m-" + Date.now(), channel, sender: user.name, role: "PCW", time: now, text });
      }, {
        app: "PCW App",
        tool: "send_encrypted_message",
        status: "PERMITTED",
        detail: `PCW ${user.name} sent encrypted message on ${channel}.`,
      });
      renderPCWMobileWorkspace(container, tabId, callbacks);
    };
  }

  wireGalleryButtons(container, callbacks.onOpenMock);
}

/* ==========================================================================
 * 4. CLIENT & FAMILY CARE PORTAL APP WORKSPACES
 * ========================================================================== */
export function renderClientMobileWorkspace(container, tabId, callbacks) {
  const s = getOSState();
  const user = s.auth.client;
  const cp = s.clientPortal;

  if (tabId === "portal-home") {
    container.innerHTML = `
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
        <div class="row between">
          <div>
            <span class="badge-ai">${icon("heart")} Client &amp; Family Care Portal</span>
            <h2 style="margin:3px 0 0;font-size:1.08rem">${user.name.split("&")[0]}</h2>
          </div>
          <nord-button size="s" id="nr-client-sso-btn">${icon("google")}&nbsp;Client SSO</nord-button>
        </div>

        <!-- Mini Nurse Rachel Clinical Avatar Greeting Card -->
        <div class="nr-clinical-avatar-stage" style="padding:10px">
          <div class="nr-avatar-portrait" style="width:62px;height:62px;flex:0 0 62px">
            ${renderNurseRachelAvatarSVG(58)}
            <span class="nr-avatar-status-dot"></span>
          </div>
          <div style="flex:1">
            <div class="row" style="gap:6px">
              <strong style="font-size:.84rem">Nurse Rachel AI (Clinical Avatar)</strong>
              <span class="nr-voice-bars"><span></span><span></span><span></span><span></span></span>
            </div>
            <p class="muted" style="margin:2px 0 6px;font-size:.74rem">
              "Good morning, Eleanor! PCW Leon completed your morning care, and Nurse Patricia is scheduled for your 2:00 PM check-in."
            </p>
            <nord-button size="s" variant="primary" data-client-goto="rachel-avatar">${icon("spark")}&nbsp;Talk to Nurse Rachel &amp; Explain Care Plan</nord-button>
          </div>
        </div>

        <!-- Appointments & Notifications -->
        <nord-card padding="m">
          <div class="row between" style="margin-bottom:6px">
            <strong style="font-size:.82rem">${icon("bell")} Appointments &amp; Care Notifications</strong>
            <nord-badge variant="highlight">${cp.appointments.length} Scheduled</nord-badge>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;font-size:.75rem">
            ${cp.appointments.map((a) => `
              <div style="padding:6px 8px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px">
                <div class="row between"><strong>${a.title}</strong><nord-badge variant="success">${a.status}</nord-badge></div>
                <div class="muted tnum">${a.when}</div>
              </div>
            `).join("")}
            ${cp.notifications.slice(0, 3).map((n) => `
              <div style="padding:6px 8px;background:var(--rachel-ai-bg);border-radius:6px">
                <strong>[${n.time}]</strong> ${n.text}
              </div>
            `).join("")}
          </div>
        </nord-card>

        ${renderTabScreenGallery("client", tabId, callbacks.onOpenMock)}
      </div>
    `;
  } else if (tabId === "rachel-avatar") {
    container.innerHTML = `
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
        <!-- Prominent Professional Clinical Avatar Header -->
        <div class="nr-clinical-avatar-stage">
          <div class="nr-avatar-portrait">
            ${renderNurseRachelAvatarSVG(80)}
            <span class="nr-avatar-status-dot"></span>
          </div>
          <div style="flex:1">
            <div class="row between">
              <span class="badge-ai">${icon("spark")} Nurse Rachel AI · Clinical Avatar</span>
              <span class="nr-voice-bars" title="Voice Synthesis Ready"><span></span><span></span><span></span><span></span></span>
            </div>
            <h2 style="margin:4px 0 2px;font-size:1.08rem">Nurse Rachel — Your Personal Care Companion</h2>
            <p class="muted" style="margin:0;font-size:.75rem">
              Bounded by Xibalba Shield (AIS ${s.aisScore.toFixed(2)}) · Explains your Care Plan in plain language &amp; connects you with your RN.
            </p>
          </div>
        </div>

        <!-- Care Plan Plain-English Explainer Buttons -->
        <nord-card padding="m">
          <strong style="font-size:.8rem;display:block;margin-bottom:6px">Tap Any Care Plan Topic for Nurse Rachel's Plain-English Explanation:</strong>
          <div class="row" style="flex-wrap:wrap;gap:5px">
            <button type="button" class="nr-sso-trigger-pill" data-avatar-ask="Explain my daily PCW bathing, dressing, and transfer care plan in plain English.">Explain My Daily ADL Schedule</button>
            <button type="button" class="nr-sso-trigger-pill" data-avatar-ask="What is Form PA-RF F-11018 and why does my signature renew my care hours?">Why Do I Sign PA-RF F-11018?</button>
            <button type="button" class="nr-sso-trigger-pill" data-avatar-ask="Explain my blood thinner (Eliquis) and fall safety precautions.">My Medication &amp; Fall Safety</button>
            <button type="button" class="nr-sso-trigger-pill" data-avatar-ask="What happens during my 60-day RN supervisory visit with Nurse Patricia?">60-Day RN Visit Explained</button>
          </div>
        </nord-card>

        <!-- Avatar Conversation Log -->
        <nord-card padding="m">
          <div style="max-height:220px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;margin-bottom:8px">
            ${cp.avatarChat.map((m) => `
              <div style="padding:8px 10px;border-radius:8px;background:${m.sender === "rachel" ? "var(--rachel-ai-bg)" : "var(--n-color-background,#f4f5f7)"};font-size:.77rem;line-height:1.4">
                <div class="row between" style="margin-bottom:2px">
                  <strong>${m.sender === "rachel" ? "Nurse Rachel AI (Clinical Avatar)" : user.name.split("&")[0]}</strong>
                  <span class="muted tnum" style="font-size:.68rem">${m.time}</span>
                </div>
                <div>${m.text}</div>
              </div>
            `).join("")}
          </div>
          <form id="nr-avatar-form" class="row" style="gap:6px">
            <input class="nr-input" id="nr-avatar-input" placeholder="Ask Nurse Rachel about your care plan, PCW schedule, or symptoms..." required />
            <nord-button type="submit" variant="primary">${icon("send")}&nbsp;Ask</nord-button>
          </form>
        </nord-card>
      </div>
    `;
  } else if (tabId === "careplan-esign") {
    container.innerHTML = `
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
        <div>
          <span class="badge-ai">${icon("signature")} Care Plan &amp; Electronic Document Signing</span>
          <h2 style="margin:3px 0 2px;font-size:1.08rem">Your Authorized Care Plan (Explained by Nurse Rachel)</h2>
        </div>

        <nord-card padding="m">
          <strong style="font-size:.82rem;display:block;margin-bottom:6px">Plain-Language Care Plan Summary (WI PCST F-11133):</strong>
          <div style="font-size:.76rem;display:flex;flex-direction:column;gap:6px">
            <div style="padding:6px 8px;background:var(--n-color-background,#f4f5f7);border-radius:6px">
              <strong>1. Morning Personal Hygiene &amp; Dressing (Daily · 9:00 AM):</strong> Your PCW helps you safely step into the shower using your shower bench and grab bars, and helps put on compression socks and non-slip shoes.
            </div>
            <div style="padding:6px 8px;background:var(--n-color-background,#f4f5f7);border-radius:6px">
              <strong>2. Safe Walking &amp; Transfers:</strong> Standby support with your walker and gait belt between bedroom, bathroom, and kitchen to prevent falls.
            </div>
            <div style="padding:6px 8px;background:var(--n-color-background,#f4f5f7);border-radius:6px">
              <strong>3. Heart-Healthy / Diabetic Meal Prep &amp; Reminders:</strong> Preparing nutritious low-sodium meals and reminding you to take your prescribed morning medications.
            </div>
          </div>
        </nord-card>

        <nord-card padding="m">
          <div class="row between" style="margin-bottom:8px">
            <strong style="font-size:.82rem">Electronic Document Signatures (ESIGN / UETA SHA-256)</strong>
            <nord-badge variant="success">256-Bit Sealed</nord-badge>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;font-size:.76rem">
            ${cp.consents.map((doc, dIdx) => `
              <div style="padding:8px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px">
                <div class="row between">
                  <strong>${doc.code} — ${doc.title}</strong>
                  <nord-badge variant="${doc.signed ? "success" : "warning"}">${doc.signed ? "Signed" : "Awaiting E-Sign"}</nord-badge>
                </div>
                ${doc.signed ? `
                  <div class="muted tnum" style="margin-top:4px">Signed by ${doc.signer} · SHA-256 Seal: ${doc.hash}</div>
                ` : `
                  <div style="margin-top:6px">
                    <nord-button size="s" variant="primary" data-esign-doc="${dIdx}" expand>${icon("signature")}&nbsp;Tap to Electronically Sign ${doc.code}</nord-button>
                  </div>
                `}
              </div>
            `).join("")}
          </div>
        </nord-card>

        ${renderTabScreenGallery("client", tabId, callbacks.onOpenMock)}
      </div>
    `;
  } else if (tabId === "comms-videocall") {
    container.innerHTML = `
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
        <div>
          <span class="badge-ai">${icon("video")} Secure Care Team Communications &amp; Telehealth</span>
          <h2 style="margin:3px 0 2px;font-size:1.08rem">Talk with Your Nurse or PCW</h2>
        </div>

        <!-- 1-Tap Request Video Session or Voice Call with Nurse -->
        <nord-card padding="m">
          <strong style="font-size:.82rem;display:block;margin-bottom:6px">Request Live Session with Supervising Nurse (Patricia Nolan, RN):</strong>
          <div class="row" style="gap:6px;flex-wrap:wrap">
            <nord-button size="s" variant="primary" data-req-call="WebRTC Video Session">${icon("video")}&nbsp;Request Video Session with Nurse</nord-button>
            <nord-button size="s" data-req-call="Encrypted Voice Call">${icon("phone")}&nbsp;Request Voice Call with Nurse</nord-button>
          </div>
          ${cp.videoCallRequests.length ? `
            <nord-banner variant="success" style="margin-top:8px">
              <strong>Active Request Sent (${cp.videoCallRequests[0].time}):</strong> ${cp.videoCallRequests[0].mode} queued with Patricia Nolan, RN — WebRTC room ready!
            </nord-banner>
          ` : ""}
        </nord-card>

        <!-- Secure Messaging with PCW & Nurse -->
        <nord-card padding="m">
          <strong style="font-size:.82rem;display:block;margin-bottom:6px">Secure Messages (Client ↔ PCW &amp; Client ↔ Nurse):</strong>
          <div style="max-height:210px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;margin-bottom:8px">
            ${s.messages.filter((m) => m.channel === "client-pcw" || m.channel === "client-rn").map((m) => `
              <div style="padding:7px 9px;border-radius:6px;background:var(--n-color-background,#f4f5f7);font-size:.76rem">
                <div class="row between">
                  <strong>${m.sender} <nord-badge variant="highlight">${m.channel === "client-pcw" ? "To/From PCW" : "To/From Nurse"}</nord-badge></strong>
                  <span class="muted tnum">${m.time}</span>
                </div>
                <div style="margin-top:2px">${m.text}</div>
              </div>
            `).join("")}
          </div>
          <form id="nr-client-msg-form" style="display:flex;flex-direction:column;gap:6px">
            <select class="nr-input" name="channel">
              <option value="client-rn">Send To: Supervising Nurse (Patricia Nolan, RN)</option>
              <option value="client-pcw">Send To: Personal Care Worker (Dana Whitfield / Leon Portis)</option>
            </select>
            <div class="row" style="gap:6px">
              <input class="nr-input" name="text" placeholder="Write a secure message to your Nurse or PCW..." required />
              <nord-button type="submit" variant="primary">${icon("send")}&nbsp;Send</nord-button>
            </div>
          </form>
        </nord-card>

        ${renderTabScreenGallery("client", tabId, callbacks.onOpenMock)}
      </div>
    `;
  } else {
    container.innerHTML = `
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
        <div class="row between">
          <div>
            <span class="badge-ai">${icon("hospital")} Client Status Updates &amp; SSO</span>
            <h2 style="margin:3px 0 0;font-size:1.08rem">Note Hospital Visits, LTC Enrollment &amp; Nurse Notes</h2>
          </div>
          <nord-button size="s" id="nr-client-sso-btn2">${icon("google")}&nbsp;SSO / Account</nord-button>
        </div>

        <nord-card padding="m">
          <strong style="font-size:.82rem;display:block;margin-bottom:4px">Tell Your Nurse About a Hospital Stay, LTC Enrollment, or Health Update:</strong>
          <p class="muted" style="margin:0 0 8px;font-size:.74rem">
            Logging a Hospital Visit automatically alerts your Nurse and pauses EVV shifts under Wis. Admin. Code § DHS 107.112(4) so your care hours are protected.
          </p>
          <form id="nr-client-event-form" style="display:flex;flex-direction:column;gap:7px">
            <select class="nr-input" name="type">
              <option value="Hospital / ER Visit Notification">Hospital / ER Visit or Admission (Triggers ADT Shift Hold)</option>
              <option value="Long-Term Care (LTC / Family Care / IRIS) Enrollment">Long-Term Care (Family Care / IRIS / Medicaid) Enrollment Update</option>
              <option value="Medication or Doctor Order Update">New Doctor Order or Medication Change</option>
              <option value="General Care Note for Nurse Rachel & RN">General Note for Nurse Case Manager</option>
            </select>
            <input class="nr-input" name="date" type="date" value="2026-11-08" required />
            <input class="nr-input" name="detail" placeholder="Describe hospital visit, LTC program enrollment, or note for the nurse..." required />
            <nord-button type="submit" variant="primary" expand>${icon("check")}&nbsp;Submit Update to Nurse &amp; Agency Cloud OS</nord-button>
          </form>
        </nord-card>

        <nord-card padding="m">
          <strong style="font-size:.82rem;display:block;margin-bottom:6px">Submitted Client Updates (Synced to Agency EHR &amp; ADT Sentinel):</strong>
          <div style="display:flex;flex-direction:column;gap:6px;font-size:.75rem">
            ${cp.reportedEvents.map((ev) => `
              <div style="padding:7px;border:1px solid var(--n-color-border,#d5d9de);border-radius:6px">
                <div class="row between"><strong>${ev.type} (${ev.date})</strong><nord-badge variant="warning">${ev.adtStatus}</nord-badge></div>
                <div class="muted" style="margin-top:2px">${ev.detail}</div>
              </div>
            `).join("")}
          </div>
        </nord-card>

        ${renderTabScreenGallery("client", tabId, callbacks.onOpenMock)}
      </div>
    `;
  }

  const ssoBtn = container.querySelector("#nr-client-sso-btn") || container.querySelector("#nr-client-sso-btn2");
  if (ssoBtn) ssoBtn.onclick = () => openAppSSOModal("client", () => renderClientMobileWorkspace(container, tabId, callbacks));

  container.querySelectorAll("[data-client-goto]").forEach((b) => {
    b.onclick = () => callbacks.onSwitchTab && callbacks.onSwitchTab(b.getAttribute("data-client-goto"));
  });

  const answerAvatar = (question) => {
    const q = question.toLowerCase();
    let reply =
      "Your Care Plan authorizes 40 hours per week of personal care (`T1019`) covering morning bathing, dressing, safe walker transfers, and diabetic meal preparation. Nurse Patricia visits every 60 days to make sure everything meets your needs.";
    if (q.includes("pa-rf") || q.includes("11018") || q.includes("sign")) {
      reply =
        "Form PA-RF F-11018 is the Wisconsin ForwardHealth Prior Authorization request. Signing it electronically confirms you agree with the care hours Dr. Chen and Nurse Patricia ordered, so Medicaid continues covering your caregiver shifts without interruption.";
    } else if (q.includes("eliquis") || q.includes("blood") || q.includes("fall") || q.includes("medication")) {
      reply =
        "Because you take Eliquis (a blood thinner), your Care Plan instructs your PCW to use only an electric razor for grooming, a soft toothbrush, and a gait belt during every transfer to prevent bruising or falls. If you ever feel dizzy, tap 'Call & Chat' to reach Nurse Patricia immediately.";
    } else if (q.includes("60-day") || q.includes("supervisory") || q.includes("patricia")) {
      reply =
        "Under Wisconsin rule DHS 105.17, Nurse Patricia checks in with you every 60 days (in person or by video) to review your vitals, make sure your PCW is doing a great job, and update your care plan if your health changes.";
    }
    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    updateOSState((st) => {
      st.clientPortal.avatarChat.push({ sender: "client", time: now, text: question });
      st.clientPortal.avatarChat.push({ sender: "rachel", time: now, text: reply });
    }, {
      app: "Client App (Nurse Rachel Avatar)",
      tool: "query_care_plan",
      status: "PERMITTED",
      detail: `Nurse Rachel Clinical Avatar explained care plan topic: "${question.slice(0, 48)}..."`,
    });
    renderClientMobileWorkspace(container, tabId, callbacks);
  };

  container.querySelectorAll("[data-avatar-ask]").forEach((b) => {
    b.onclick = () => answerAvatar(b.getAttribute("data-avatar-ask"));
  });

  const avForm = container.querySelector("#nr-avatar-form");
  if (avForm) {
    avForm.onsubmit = (e) => {
      e.preventDefault();
      const inp = container.querySelector("#nr-avatar-input");
      if (inp && inp.value.trim()) answerAvatar(inp.value.trim());
    };
  }

  container.querySelectorAll("[data-esign-doc]").forEach((b) => {
    b.onclick = () => {
      const idx = parseInt(b.getAttribute("data-esign-doc"), 10);
      const hash = "0x" + Math.random().toString(16).slice(2, 10) + "...e91a";
      updateOSState((st) => {
        st.clientPortal.consents[idx].signed = true;
        st.clientPortal.consents[idx].signer = user.name;
        st.clientPortal.consents[idx].hash = hash;
      }, {
        app: "Client App",
        tool: "esign_consent_uetaseal",
        status: "PERMITTED",
        detail: `${user.name} electronically signed ${cp.consents[idx].code} (${hash}).`,
      });
      renderClientMobileWorkspace(container, tabId, callbacks);
    };
  });

  container.querySelectorAll("[data-req-call]").forEach((b) => {
    b.onclick = () => {
      const mode = b.getAttribute("data-req-call");
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      updateOSState((st) => {
        st.clientPortal.videoCallRequests.unshift({
          id: "vc-" + Date.now(),
          client: user.name.split("&")[0].trim(),
          mode,
          time: now,
          reason: "Care plan & symptom check-in requested from Client Portal",
        });
      }, {
        app: "Client App",
        tool: "dispatch_rn_escalation",
        status: "PERMITTED",
        detail: `Client requested ${mode} with Supervising RN Patricia Nolan.`,
      });
      renderClientMobileWorkspace(container, tabId, callbacks);
    };
  });

  const cMsgForm = container.querySelector("#nr-client-msg-form");
  if (cMsgForm) {
    cMsgForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(cMsgForm);
      const channel = String(fd.get("channel"));
      const text = String(fd.get("text"));
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      updateOSState((st) => {
        st.messages.push({ id: "m-" + Date.now(), channel, sender: user.name.split("&")[0].trim(), role: "Client", time: now, text });
      }, {
        app: "Client App",
        tool: "client_secure_message",
        status: "PERMITTED",
        detail: `Client sent encrypted message on ${channel}.`,
      });
      renderClientMobileWorkspace(container, tabId, callbacks);
    };
  }

  const evForm = container.querySelector("#nr-client-event-form");
  if (evForm) {
    evForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(evForm);
      const type = String(fd.get("type"));
      const date = String(fd.get("date"));
      const detail = String(fd.get("detail"));
      const isHosp = type.toLowerCase().includes("hospital");
      updateOSState((st) => {
        st.clientPortal.reportedEvents.unshift({
          id: "evt-" + Date.now(),
          type,
          date,
          detail,
          adtStatus: isHosp ? "DHS 107.112(4) EVV Hold + RN Alerted" : "Synced to RN & Agency Chart",
        });
      }, {
        app: "Client App",
        tool: isHosp ? "adt_hospital_hold_sentinel" : "client_care_update",
        status: "PERMITTED",
        detail: `Client reported ${type} (${date}): ${detail}`,
      });
      renderClientMobileWorkspace(container, tabId, callbacks);
    };
  }

  wireGalleryButtons(container, callbacks.onOpenMock);
}
