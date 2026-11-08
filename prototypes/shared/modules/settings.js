// Module: Agency System Settings & Module Configuration
// Dedicated workspace for configuring navigation rail modules, agency credentials, Alt-EVV gateway, and UI preferences.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";

export const ALL_OPERATIONAL_MODULES = [
  // Clinical & Care
  {
    id: "referrals",
    label: "Referrals & Intake",
    category: "Clinical & Care",
    icon: "doc",
    description: "Referral intake pipeline, physician F2F tracking, and ForwardHealth prior authorization.",
  },
  {
    id: "care-maximizer",
    label: "Care Maximizer",
    category: "Clinical & Care",
    icon: "spark",
    description: "AI-driven care authorization, schedule optimization, and § DHS 107.112 plan compliance.",
  },
  {
    id: "ehr",
    label: "Clinical EHR Chart",
    category: "Clinical & Care",
    icon: "vitals",
    description: "Longitudinal patient chart, ICD-10 diagnoses, e-MAR medications with high-risk alerts.",
  },
  {
    id: "crm",
    label: "Client CRM",
    category: "Clinical & Care",
    icon: "user",
    description: "Wisconsin Medicaid Title XIX client directory, real-time X12 271 eligibility, and care teams.",
  },
  {
    id: "vault",
    label: "Document Vault",
    category: "Clinical & Care",
    icon: "lock",
    description: "SHA-256 Merkle root sealed clinical files, signed PDFs, and tamper-evident audit ledger.",
  },
  {
    id: "roi-esign",
    label: "ROI & E-Sign",
    category: "Clinical & Care",
    icon: "signature",
    description: "ForwardHealth F-11018/F-11133 prior authorization e-signatures and SMS client dispatches.",
  },
  {
    id: "contacts",
    label: "Contacts Directory",
    category: "Clinical & Care",
    icon: "users",
    description: "Clinical rolodex, multi-disciplinary care circles, contact linking, and custom labels.",
  },

  // Communications Suite
  {
    id: "fax",
    label: "eFax Cloud Center",
    category: "Communications",
    icon: "printer",
    description: "T.38 HIPAA cloud faxing, physician order signatures, ADRC packets, and automated OCR.",
  },
  {
    id: "email",
    label: "HIPAA Encrypted Email",
    category: "Communications",
    icon: "mail",
    description: "Direct secure messaging with ADRC case managers, payers, and physician clinics.",
  },
  {
    id: "voice",
    label: "Voice & Voicemail",
    category: "Communications",
    icon: "phone",
    description: "WebRTC clinical dialer, automated voicemail transcription, and EHR recording filing.",
  },
  {
    id: "video",
    label: "Video Telehealth",
    category: "Communications",
    icon: "video",
    description: "Supervisory RN consults, remote wound assessments, and multi-party family conferences.",
  },
  {
    id: "messaging",
    label: "Field Messaging",
    category: "Communications",
    icon: "chat",
    description: "2-way SMS dispatch with PCW field staff, care circle updates, and client arrival alerts.",
  },

  // Operations & Compliance
  {
    id: "billing",
    label: "Claims & Billing",
    category: "Operations & Compliance",
    icon: "dollar",
    description: "ForwardHealth X12 837P EDI batches, 999 acknowledgments, and Day-61 recoupment watch.",
  },
  {
    id: "evv",
    label: "Sandata Alt-EVV",
    category: "Operations & Compliance",
    icon: "clock",
    description: "Real-time Sandata Alt-EVV v3.4 mTLS sync, 64-ft geofencing audits, and ADL variance checks.",
  },
  {
    id: "background",
    label: "Caregiver Background",
    category: "Operations & Compliance",
    icon: "shield",
    description: "Wis. Stat. § 50.065 & DHS 12 background checks, BID Form F-82064, and DOJ/FBI clearances.",
  },
  {
    id: "hr-security",
    label: "HR & Credentialing",
    category: "Operations & Compliance",
    icon: "award",
    description: "I-9/W-2 verifications, annual TB screenings, CPR tracking, and Ed25519 device identities.",
  },
  {
    id: "governance",
    label: "Statutory RAG",
    category: "Operations & Compliance",
    icon: "book",
    description: "Hermes-HIPAA governance harness, Wisconsin Administrative Code RAG, and audit defense.",
  },
];

function getStoredModuleIds() {
  try {
    const raw = localStorage.getItem("nr_enabled_modules");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (err) {}
  return ALL_OPERATIONAL_MODULES.map((m) => m.id);
}

export default {
  id: "settings",
  tabId: "settings",
  label: "Settings",
  shortLabel: "Module config, agency credentials & preferences",
  icon: "settings",
  badge: "System",
  category: "Operations & Compliance",

  render(container, ctx = {}) {
    let enabledIds = getStoredModuleIds();

    function renderUI() {
      const totalMods = ALL_OPERATIONAL_MODULES.length;
      const activeCount = enabledIds.length;

      container.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:16px;width:100%;max-width:1440px;margin:0 auto">
          <!-- Header Banner -->
          <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
            <div class="row between" style="flex-wrap:wrap;gap:12px">
              <div>
                <span class="badge-ai">${icon("settings")} Agency OS Configuration · Clinical Preferences</span>
                <h2 style="margin:4px 0 2px;font-size:1.3rem;color:var(--nord0,#2e3440)">
                  Agency Preferences &amp; Module Configuration
                </h2>
                <p class="muted" style="margin:0;font-size:.8rem;color:var(--nord3,#4c566a);max-width:850px">
                  Customize which operational modules appear in your navigation rail, verify Wisconsin Title XIX provider credentials, and configure display security settings.
                </p>
              </div>
              <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap">
                <span class="chip chip-ok" id="activeModulesPill" style="font-size:.76rem;padding:4px 10px">
                  ${icon("check")}&nbsp;${activeCount} of ${totalMods} Modules Active
                </span>
                <span class="chip" style="font-size:.76rem;padding:4px 10px;background:var(--nord6,#eceff4);border:1px solid var(--nord4,#d8dee9);color:var(--nord1,#3b4252)">
                  ${icon("shield")}&nbsp;Wis. DHS 105.17 Enforced
                </span>
              </div>
            </div>
          </nord-card>

          <!-- Notification Toast (Inline) -->
          <div id="settingsToast" style="display:none;padding:10px 16px;border-radius:8px;background:rgba(163,190,140,0.18);border:1px solid var(--nord14,#a3be8c);color:var(--nord0,#2e3440);font-size:.82rem;align-items:center;gap:10px">
            <span style="color:var(--nord14,#a3be8c)">${icon("check")}</span>
            <span id="settingsToastMsg" style="font-weight:600">Preferences updated successfully.</span>
          </div>

          <!-- Section 1: Navigation Rail Module Configuration -->
          <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
            <div class="row between" style="border-bottom:1px solid var(--nord4,#d8dee9);padding-bottom:12px;margin-bottom:16px;flex-wrap:wrap;gap:12px">
              <div>
                <h3 style="margin:0 0 4px;font-size:1.05rem;color:var(--nord0,#2e3440);display:flex;align-items:center;gap:8px">
                  <span style="color:var(--nord10,#5e81ac)">${icon("grid")}</span>
                  Navigation Rail Module Visibility
                </h3>
                <p class="muted" style="margin:0;font-size:.78rem;color:var(--nord3,#4c566a)">
                  Select which modules appear in the left rail. Unchecked modules remain active in the system but are hidden from the navigation bar.
                </p>
              </div>
              <div class="row" style="gap:8px;flex-wrap:wrap">
                <nord-button size="s" variant="plain" id="btnSelectAllMods">Select All</nord-button>
                <nord-button size="s" variant="plain" id="btnResetDefaultMods">Reset Defaults</nord-button>
                <nord-button size="s" variant="primary" id="btnSaveModuleConfig">
                  ${icon("check")}&nbsp;Save &amp; Apply Navigation
                </nord-button>
              </div>
            </div>

            <!-- Categories Grid -->
            <div style="display:flex;flex-direction:column;gap:18px">
              ${["Clinical & Care", "Communications", "Operations & Compliance"].map((cat) => {
                const catMods = ALL_OPERATIONAL_MODULES.filter((m) => m.category === cat);
                return `
                  <div style="background:var(--nord6,#eceff4);border:1px solid var(--nord4,#d8dee9);border-radius:8px;padding:14px">
                    <div class="row between" style="margin-bottom:12px;padding-bottom:6px;border-bottom:1px solid rgba(216,222,233,0.8)">
                      <strong style="font-size:.84rem;color:var(--nord0,#2e3440);display:flex;align-items:center;gap:6px">
                        ${cat === "Clinical & Care" ? icon("vitals") : cat === "Communications" ? icon("chat") : icon("shield")}
                        ${cat} (${catMods.length} Modules)
                      </strong>
                      <span class="muted" style="font-size:.72rem">
                        ${catMods.filter((m) => enabledIds.includes(m.id)).length} of ${catMods.length} Enabled
                      </span>
                    </div>

                    <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(320px, 1fr));gap:10px">
                      ${catMods.map((m) => {
                        const isChecked = enabledIds.includes(m.id);
                        return `
                          <label style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border-radius:6px;background:#ffffff;border:1px solid ${isChecked ? "var(--nord8,#88c0d0)" : "var(--nord4,#d8dee9)"};cursor:pointer;transition:border-color .15s, box-shadow .15s;user-select:none" class="nr-mod-card">
                            <input type="checkbox" value="${m.id}" class="nr-mod-toggle" ${isChecked ? "checked" : ""} style="margin-top:3px;accent-color:var(--nord10,#5e81ac);width:16px;height:16px;cursor:pointer">
                            <div style="flex:1;min-width:0">
                              <div class="row between" style="margin-bottom:2px">
                                <strong style="font-size:.82rem;color:var(--nord0,#2e3440);display:flex;align-items:center;gap:6px">
                                  <span style="color:var(--nord9,#81a1c1)">${icon(m.icon)}</span>
                                  ${m.label}
                                </strong>
                                <span class="tag" style="font-size:.62rem;padding:1px 5px;background:var(--nord6,#eceff4);border-radius:3px;color:var(--nord3,#4c566a)">
                                  :${m.id}
                                </span>
                              </div>
                              <p style="margin:0;font-size:.72rem;color:var(--nord3,#4c566a);line-height:1.3">
                                ${m.description}
                              </p>
                            </div>
                          </label>
                        `;
                      }).join("")}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>

            <div class="row between" style="margin-top:16px;padding-top:14px;border-top:1px solid var(--nord4,#d8dee9)">
              <div class="muted" style="font-size:.74rem">
                Tip: Changes apply immediately to the left sidebar without losing your current patient session.
              </div>
              <nord-button size="s" variant="primary" id="btnSaveModuleConfigBottom">
                ${icon("check")}&nbsp;Save &amp; Apply Navigation
              </nord-button>
            </div>
          </nord-card>

          <!-- Section 2: Agency Identity & Wisconsin Medicaid Setup -->
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(420px, 1fr));gap:16px">
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <h3 style="margin:0 0 12px;font-size:1.02rem;color:var(--nord0,#2e3440);display:flex;align-items:center;gap:8px">
                <span style="color:var(--nord10,#5e81ac)">${icon("building")}</span>
                Wisconsin Medicaid Agency Profile
              </h3>
              <div style="display:flex;flex-direction:column;gap:10px;font-size:.8rem">
                <div class="row between" style="padding:6px 0;border-bottom:1px solid var(--nord6,#eceff4)">
                  <span class="muted">Agency Legal Entity:</span>
                  <strong style="color:var(--nord0,#2e3440)">Lakeshore Health Services LLC</strong>
                </div>
                <div class="row between" style="padding:6px 0;border-bottom:1px solid var(--nord6,#eceff4)">
                  <span class="muted">ForwardHealth Medicaid NPI:</span>
                  <span class="font-tabular-data" style="font-family:'JetBrains Mono',monospace;color:var(--nord10,#5e81ac)">WI-PCA-44910</span>
                </div>
                <div class="row between" style="padding:6px 0;border-bottom:1px solid var(--nord6,#eceff4)">
                  <span class="muted">EDI Submitter ID:</span>
                  <span class="font-tabular-data" style="font-family:'JetBrains Mono',monospace">WI-SUB-9941</span>
                </div>
                <div class="row between" style="padding:6px 0;border-bottom:1px solid var(--nord6,#eceff4)">
                  <span class="muted">Sandata Alt-EVV Account:</span>
                  <span class="chip chip-ok" style="font-size:.72rem">${icon("check")}&nbsp;SAN-WI-88201 (mTLS Connected)</span>
                </div>
                <div class="row between" style="padding:6px 0">
                  <span class="muted">Supervising RN:</span>
                  <strong style="color:var(--nord0,#2e3440)">Patricia Nolan, RN, BSN (#RN-184920)</strong>
                </div>
              </div>
            </nord-card>

            <!-- Section 3: Interface & Security Preferences -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <h3 style="margin:0 0 12px;font-size:1.02rem;color:var(--nord0,#2e3440);display:flex;align-items:center;gap:8px">
                <span style="color:var(--nord10,#5e81ac)">${icon("shield")}</span>
                Interface, Security &amp; Ledger
              </h3>
              <div style="display:flex;flex-direction:column;gap:10px;font-size:.8rem">
                <div class="row between" style="padding:6px 0;border-bottom:1px solid var(--nord6,#eceff4)">
                  <span class="muted">Color Theme:</span>
                  <span class="chip" style="background:var(--nord6,#eceff4);border:1px solid var(--nord4,#d8dee9);font-weight:600">
                    Nord Clinical (Navy &amp; Snow)
                  </span>
                </div>
                <div class="row between" style="padding:6px 0;border-bottom:1px solid var(--nord6,#eceff4)">
                  <span class="muted">Ed25519 Device Key:</span>
                  <span class="font-tabular-data" style="font-family:'JetBrains Mono',monospace;font-size:.72rem;color:var(--nord3,#4c566a)">
                    did:integrity:68fed1331...
                  </span>
                </div>
                <div class="row between" style="padding:6px 0;border-bottom:1px solid var(--nord6,#eceff4)">
                  <span class="muted">HIPAA Idle Session Lock:</span>
                  <strong style="color:var(--nord0,#2e3440)">15 Minutes (Active)</strong>
                </div>
                <div class="row between" style="padding:6px 0">
                  <span class="muted">FIPS 140-3 Hardware Token:</span>
                  <span class="chip chip-ok" style="font-size:.72rem">${icon("check")}&nbsp;Enforced (§ 164.312)</span>
                </div>
              </div>
            </nord-card>
          </div>
        </div>
      `;

      attachHandlers();
    }

    function showToast(msg) {
      const toast = container.querySelector("#settingsToast");
      const msgEl = container.querySelector("#settingsToastMsg");
      if (toast && msgEl) {
        msgEl.textContent = msg;
        toast.style.display = "flex";
        setTimeout(() => {
          toast.style.display = "none";
        }, 4000);
      }
    }

    function saveConfig() {
      const selected = [];
      container.querySelectorAll(".nr-mod-toggle:checked").forEach((cb) => {
        selected.push(cb.value);
      });

      if (selected.length === 0) {
        alert("Please enable at least one module for the navigation rail.");
        return;
      }

      enabledIds = selected;
      localStorage.setItem("nr_enabled_modules", JSON.stringify(selected));

      // Trigger navigation re-render in desktop-os.html
      if (typeof window.nrReRenderNav === "function") {
        window.nrReRenderNav();
      }

      showToast(`Navigation rail updated successfully: ${selected.length} of ${ALL_OPERATIONAL_MODULES.length} modules active.`);
      
      const pill = container.querySelector("#activeModulesPill");
      if (pill) {
        pill.innerHTML = `${icon("check")}&nbsp;${selected.length} of ${ALL_OPERATIONAL_MODULES.length} Modules Active`;
      }
    }

    function attachHandlers() {
      const btnSaveTop = container.querySelector("#btnSaveModuleConfig");
      const btnSaveBottom = container.querySelector("#btnSaveModuleConfigBottom");
      if (btnSaveTop) btnSaveTop.onclick = saveConfig;
      if (btnSaveBottom) btnSaveBottom.onclick = saveConfig;

      const btnSelectAll = container.querySelector("#btnSelectAllMods");
      if (btnSelectAll) {
        btnSelectAll.onclick = () => {
          container.querySelectorAll(".nr-mod-toggle").forEach((cb) => (cb.checked = true));
        };
      }

      const btnReset = container.querySelector("#btnResetDefaultMods");
      if (btnReset) {
        btnReset.onclick = () => {
          container.querySelectorAll(".nr-mod-toggle").forEach((cb) => (cb.checked = true));
        };
      }
    }

    renderUI();
  },
};
