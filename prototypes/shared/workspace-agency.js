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
} from "./os-state.js";
import { openAppSSOModal } from "./navbars.js";
import { renderTabScreenGallery, wireGalleryButtons } from "./workspace-common.js";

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
                  <div style="background:var(--n-color-background,#f4f5f7);border:1px solid var(--n-color-border,#d5d9de);border-radius:8px;padding:9px;display:flex;flex-direction:column;gap:8px;min-height:320px">
                    <div style="border-bottom:2px solid var(--rachel-ai);padding-bottom:6px">
                      <div class="row between">
                        <strong style="font-size:.77rem">${stg.title}</strong>
                        <nord-badge variant="${stg.id === "pa_approved" ? "success" : "highlight"}">${cards.length}</nord-badge>
                      </div>
                      <div class="muted" style="font-size:.68rem">${stg.desc}</div>
                    </div>

                    ${cards.map((c) => `
                      <div style="background:var(--n-color-surface,#fff);border:1px solid var(--n-color-border,#d5d9de);border-radius:7px;padding:9px;font-size:.74rem;display:flex;flex-direction:column;gap:5px;box-shadow:0 2px 5px rgba(0,0,0,.04)">
                        <div class="row between">
                          <strong style="font-size:.82rem">${c.name}</strong>
                          <span class="muted tnum" style="font-size:.68rem">MID ${c.medicaidId}</span>
                        </div>
                        <div class="muted" style="font-size:.7rem"><strong>Referral:</strong> ${c.referralSource}</div>
                        <div style="font-size:.7rem">
                          <span style="display:block"><strong>271 Ins:</strong> <span style="color:var(--clock-ok)">${c.insurance271Status}</span></span>
                          <span style="display:block"><strong>RN PCST:</strong> ${c.initialAssessmentDate}</span>
                          <span style="display:block"><strong>30d MD F2F:</strong> <span style="color:${c.f2fStatus.includes("URGENT") ? "var(--clock-crit)" : "inherit"}">${c.f2fStatus}</span></span>
                          <span style="display:block"><strong>ROI / EHR:</strong> ${c.roiStatus}</span>
                          <span style="display:block"><strong>PA / Units:</strong> <strong class="tnum" style="color:var(--rachel-ai)">${c.paNumber} (${c.weeklyHours} hrs/wk · ${c.weeklyUnits} u)</strong></span>
                        </div>
                        <div style="font-size:.69rem;padding:4px 6px;border-radius:4px;background:var(--rachel-ai-bg);color:var(--rachel-ai)">
                          <strong>Next:</strong> ${stgIdx < KANBAN_STAGES.length - 1 ? "Advance to " + KANBAN_STAGES[stgIdx + 1].title : "Maintain PA & recertify at Day 60"}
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
      const opt = q.options[ans] || q.options[0];
      if (opt) bonusHrs += opt.bonusHours;
    });
    const baseline = +(wiz.baselineHours ?? wiz.baseHours ?? 22.0);
    const maxHours = +(baseline + bonusHrs).toFixed(1);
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
                      <div style="font-size:.7rem;font-weight:700;color:var(--rachel-ai);text-transform:uppercase">${q.step}</div>
                      <strong style="font-size:.82rem;display:block;margin:2px 0 4px">${q.question}</strong>
                      <div class="muted" style="font-size:.71rem;margin-bottom:6px">💡 <em>${q.statutoryHint}</em></div>
                      <select class="nr-input" data-tt-question="${q.id}" style="font-size:.76rem;font-weight:600">
                        ${q.options.map((opt, oi) => `
                          <option value="${oi}" ${String(oi) === String(currentVal) ? "selected" : ""}>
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
                  ${selectedClient.aiSummarizedNarrative}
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

                <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;background:var(--n-color-background,#f8fafc);padding:8px;border-radius:6px">
                  <div><strong>Member Name:</strong> ${selectedClient.name}</div>
                  <div><strong>ForwardHealth MID:</strong> <code class="tnum">${selectedClient.mid}</code></div>
                  <div><strong>DOB / Program:</strong> ${selectedClient.dob} · ${selectedClient.program}</div>
                  <div><strong>Billing Provider NPI:</strong> <code class="tnum">${agency.npi}</code></div>
                  <div><strong>Ordering Physician:</strong> ${selectedClient.physician}</div>
                  <div><strong>30-Day MD F2F Date:</strong> ${selectedClient.f2fDate} (${selectedClient.f2fStatus})</div>
                </div>

                <div>
                  <strong>ICD-10 Diagnoses (From EHR Chart):</strong>
                  <div class="row" style="flex-wrap:wrap;gap:4px;margin-top:3px">
                    ${selectedClient.diagnoses.map((d) => `<span class="chip">${d.code} — ${d.desc}</span>`).join("")}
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
                    <strong>Box 24 / 18A Medical Necessity Justification:</strong> ${selectedClient.aiSummarizedNote || selectedClient.aiSummarizedNarrative || "Medically necessary personal care services under Wis. Admin. Code § DHS 107.112."}
                  </div>
                </div>

                <div class="row between" style="padding-top:6px;border-top:1px solid var(--n-color-border,#d5d9de);font-size:.71rem">
                  <span><strong>RN Preparer Signature:</strong> ${user.name} (${(user.did || "did:integrity:agency-admin").slice(0, 22)}…)</span>
                  <span class="tnum">SHA-256: 0x${(selectedClient.mid || selectedClient.medicaidId || "4490112940").slice(-4)}9f4c…e81a</span>
                </div>
              </div>

              <!-- 1-Click Auto-Fill All & Dispatch Actions -->
              <div class="row" style="flex-wrap:wrap;gap:6px;margin-top:10px">
                <nord-button size="s" variant="primary" id="nr-autofill-save-ehr-btn">
                  ${icon("shield")}&nbsp;Auto-Fill &amp; Save to EHR
                </nord-button>
                <nord-button size="s" id="nr-autofill-send-esign-btn">
                  ${icon("send")}&nbsp;Send for E-Sig + SMS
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
                    </tr>
                  </thead>
                  <tbody>
                    ${rec.savedFiles.map((f) => `
                      <tr style="border-top:1px solid var(--n-color-border,#e5e8eb)">
                        <td style="padding:6px 8px"><strong>${f.name}</strong><div class="muted tnum" style="font-size:.68rem">${f.date}</div></td>
                        <td style="padding:6px 8px"><nord-badge variant="highlight">${f.type}</nord-badge></td>
                        <td style="padding:6px 8px">${f.source}<br/><nord-badge variant="success">Sealed in EHR</nord-badge></td>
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
}

