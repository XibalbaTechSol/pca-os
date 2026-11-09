/* PCW Mobile Field & Job Portal Workspaces (`workspace-pcw.js`) */
import { icon } from "./icons.js";
import { getOSState, updateOSState, SANDATA_PAINPOINTS } from "./os-state.js";
import { openAppSSOModal } from "./navbars.js";
import { renderTabScreenGallery, wireGalleryButtons } from "./workspace-common.js";

function showPcwToast(msg, variant = "highlight") {
  const existing = document.getElementById("nr-pcw-toast");
  if (existing) existing.remove();
  const toast = document.createElement("div");
  toast.id = "nr-pcw-toast";
  toast.style.cssText = "position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:99999;max-width:92%;background:#1e293b;color:#f8fafc;padding:10px 14px;border-radius:8px;font-size:.76rem;box-shadow:0 8px 24px rgba(0,0,0,0.3);display:flex;align-items:center;gap:8px;border-left:4px solid var(--rachel-ai);animation:slideUp 0.25s ease;";
  toast.innerHTML = `<span>${variant === "danger" ? "⚠️" : variant === "success" ? "✅" : "ℹ️"}</span><span>${msg}</span>`;
  document.body.appendChild(toast);
  setTimeout(() => { if (toast.parentNode) toast.remove(); }, 3500);
}

/* ==========================================================================
 * 3. PCW MOBILE FIELD & JOB PORTAL WORKSPACES
 * ========================================================================== */
export function renderPCWMobileWorkspace(container, tabId, callbacks) {
  const s = getOSState();
  const user = s.auth.pcw;
  const p = s.pcwPortal;
  const off = s.offlineState || { isOffline: false, pendingQueue: [], syncHistory: [] };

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

        <!-- Track 1: Offline PWA & Rural Background Sync Status Banner -->
        <nord-card padding="s" style="background:${off.isOffline ? "#fff8f6" : "#f0fdf4"};border:1px solid ${off.isOffline ? "var(--clock-warn)" : "#bbf7d0"}">
          <div class="row between" style="flex-wrap:wrap;gap:8px">
            <div style="display:flex;align-items:center;gap:6px">
              <span style="font-size:1rem">${off.isOffline ? "⚠️" : "📶"}</span>
              <div>
                <strong style="font-size:.78rem;color:${off.isOffline ? "#9a3412" : "#166534"}">
                  ${off.isOffline ? "Offline Enclave Active (Rural Cellular Dead-Zone)" : "Cellular Online (Verizon 5G UW)"}
                </strong>
                <div class="muted" style="font-size:.70rem">
                  ${off.isOffline ? "Vernon & Crawford County Hills · Monotonic Clock Active · " + off.pendingQueue.length + " Queued" : "Sandata Alt-EVV v3.4 mTLS 1.3 Active (138ms latency)"}
                </div>
              </div>
            </div>
            <nord-button size="s" variant="${off.isOffline ? "primary" : "plain"}" id="nr-pcw-toggle-offline-btn">
              ${off.isOffline ? "📶 Restore 5G & Sync (RC05)" : "📡 Simulate Rural Dead-Zone"}
            </nord-button>
          </div>
          ${off.isOffline && off.pendingQueue.length > 0 ? `
            <div style="margin-top:8px;padding:6px 8px;border-radius:4px;background:#fee2e2;font-size:.70rem;color:#991b1b">
              <strong>Pending Enclave Queue (${off.pendingQueue.length} items):</strong>
              ${off.pendingQueue.map((q) => `<div style="margin-top:2px">• ${q.action} at ${q.clockTime} (${q.reasonCode}) — SHA-256: <code>${q.hash}</code></div>`).join("")}
            </div>
          ` : ""}
        </nord-card>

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
              ${icon("clock")}&nbsp;${p.clockedIn ? (off.isOffline ? "Clock Out (Queue in Offline Enclave)" : "Clock Out & Transmit Sandata Alt-EVV v3.4") : (off.isOffline ? "Clock In (Queue in Offline Enclave)" : "Clock In (Verify Cures Act 6 Elements)")}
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

  const offlineToggleBtn = container.querySelector("#nr-pcw-toggle-offline-btn");
  if (offlineToggleBtn) {
    offlineToggleBtn.onclick = () => {
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      updateOSState((st) => {
        if (!st.offlineState) st.offlineState = { isOffline: false, pendingQueue: [], syncHistory: [] };
        const wasOffline = st.offlineState.isOffline;
        if (wasOffline) {
          // Restore cellular & background sync
          const count = st.offlineState.pendingQueue.length;
          st.offlineState.isOffline = false;
          st.offlineState.networkStatus = "online";
          st.offlineState.lastSyncTimestamp = now;
          if (count > 0) {
            st.offlineState.syncHistory.unshift({
              batchId: "SYNC-OFFLINE-" + Math.floor(1000 + Math.random() * 9000),
              syncedAt: now,
              itemCount: count,
              cmsReasonCode: "RC05",
              reasonDescription: "Service Outage / Rural Cellular Dead-Zone Reconciled",
              sandataAck: "ACK_OK_200 (Batch SAN_WI_SYNC_" + Math.floor(10000 + Math.random() * 90000) + ")",
              status: "Synced · 0% Penalty",
              hash: "0xsync_" + Math.random().toString(16).slice(2, 10),
            });
            st.offlineState.pendingQueue = [];
          }
        } else {
          // Enter offline dead-zone
          st.offlineState.isOffline = true;
          st.offlineState.networkStatus = "offline_dead_zone";
        }
      }, {
        app: "PCW App",
        tool: "toggle_cellular_enclave",
        status: "PERMITTED",
        detail: `PCW ${user.name} toggled connectivity to ${!off.isOffline ? "Rural Dead-Zone Enclave" : "5G Online Sync"}.`,
      });
      showPcwToast(
        !off.isOffline
          ? "Rural Enclave Mode Active (Vernon County Valley). Local monotonic clock will queue all EVV & ADL actions."
          : "Cellular 5G Signal Restored! Synced offline enclave visits to Sandata Alt-EVV v3.4 under CMS Reason Code RC05.",
        !off.isOffline ? "highlight" : "success"
      );
      renderPCWMobileWorkspace(container, tabId, callbacks);
    };
  }

  const clkBtn = container.querySelector("#nr-pcw-clock-btn");
  if (clkBtn) {
    clkBtn.onclick = () => {
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const nextClockState = !p.clockedIn;
      updateOSState((st) => {
        st.pcwPortal.clockedIn = nextClockState;
        if (st.pcwPortal.clockedIn) st.pcwPortal.clockInTime = now;
        else st.pcwPortal.billableUnits = 8;

        if (st.offlineState && st.offlineState.isOffline) {
          st.offlineState.pendingQueue.push({
            id: "off-punch-" + Date.now(),
            type: "EVV_PUNCH",
            action: nextClockState ? "Clock In" : "Clock Out",
            monotonicTime: new Date().toISOString(),
            clockTime: now,
            client: "Arthur Kowalski",
            worker: user.name,
            reasonCode: "RC05",
            reasonDescription: "Service Outage / Rural Cellular Dead-Zone Reconciled",
            hash: "0xoff_" + Math.random().toString(16).slice(2, 10),
          });
        }
      }, {
        app: "PCW App",
        tool: off.isOffline ? "offline_enclave_punch" : "sandata_evv_punch",
        status: "PERMITTED",
        detail: `${user.name} recorded ${off.isOffline ? "Monotonic Offline Enclave" : "Cures Act EVV"} ${nextClockState ? "Clock-In" : "Clock-Out"} at ${now}.`,
      });
      showPcwToast(
        off.isOffline
          ? `Punch queued in Offline Hardware Enclave (${now}). Auto-syncs to Sandata v3.4 with RC05 on reconnection.`
          : `Cures Act EVV ${nextClockState ? "Clock-In" : "Clock-Out"} transmitted to Sandata v3.4 via mTLS.`,
        "success"
      );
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
        if (st.offlineState && st.offlineState.isOffline) {
          st.offlineState.pendingQueue.push({
            id: "off-adl-" + Date.now(),
            type: "ADL_RECORD",
            action: `ADL: ${adl.task}`,
            monotonicTime: new Date().toISOString(),
            clockTime: now,
            client: "Arthur Kowalski",
            worker: user.name,
            reasonCode: "RC05",
            reasonDescription: "Offline Local Agent Note",
            hash: "0xadl_" + Math.random().toString(16).slice(2, 10),
          });
        }
      }, {
        app: "PCW App (Rachel-Micro 1.8B)",
        tool: "record_adl_observation",
        status: "PERMITTED",
        detail: `Completed ADL "${p.localAgentAdls[aIdx].task}" with natural audit-proof clinical variance.`,
      });
      showPcwToast(`ADL "${p.localAgentAdls[aIdx].task.split(" (")[0]}" recorded with audit-proof variance note.`, "success");
      renderPCWMobileWorkspace(container, tabId, callbacks);
    };
  });

  container.querySelectorAll("[data-quiz-idx]").forEach((btn) => {
    btn.onclick = () => {
      const qIdx = parseInt(btn.getAttribute("data-quiz-idx"), 10);
      const cIdx = parseInt(btn.getAttribute("data-choice-idx"), 10);
      const isCorrect = cIdx === p.quizzes[qIdx].correctIdx;
      updateOSState((st) => {
        const qz = st.pcwPortal.quizzes[qIdx];
        if (isCorrect) {
          qz.passed = true;
          qz.score = "100%";
        }
      }, {
        app: "PCW Academy",
        tool: "complete_ceu_quiz",
        status: "PERMITTED",
        detail: `${user.name} answered training quiz: ${p.quizzes[qIdx].title}.`,
      });
      if (isCorrect) {
        showPcwToast("Correct! 100% on DHS 105.17 competency checkpoint.", "success");
      } else {
        showPcwToast("Review clinical guideline: Choose the option that complies with DHS 105.17 safety rules.", "danger");
      }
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

