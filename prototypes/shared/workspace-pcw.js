/* PCW Mobile Field & Job Portal Workspaces (`workspace-pcw.js`) */
import { icon } from "./icons.js";
import { getOSState, updateOSState, SANDATA_PAINPOINTS } from "./os-state.js";
import { openAppSSOModal } from "./navbars.js";
import { renderTabScreenGallery, wireGalleryButtons } from "./workspace-common.js";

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

