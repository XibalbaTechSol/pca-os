/* Client & Family Care Portal App Workspaces (`workspace-client.js`) */
import { visits } from "./fixtures.js";
import { icon } from "./icons.js";
import { getOSState, updateOSState } from "./os-state.js";
import { openAppSSOModal } from "./navbars.js";
import { renderNurseRachelAvatarSVG, renderTabScreenGallery, wireGalleryButtons } from "./workspace-common.js";

/* ==========================================================================
 * 4. CLIENT & FAMILY CARE PORTAL APP WORKSPACES
 * ========================================================================== */
let activeSigningDocIdx = null;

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
              <div style="padding:10px;border:1px solid ${doc.signed ? "#10b981" : "#cbd5e1"};border-radius:8px;background:${doc.signed ? "#f0fdf4" : "var(--n-color-surface,#fff)"}">
                <div class="row between" style="align-items:flex-start">
                  <div>
                    <div class="row" style="gap:5px;align-items:center">
                      <strong>${doc.code}</strong>
                      <span class="chip" style="font-size:.65rem">Official WI Form</span>
                    </div>
                    <span style="display:block;margin-top:2px;font-size:.74rem;color:#334155">${doc.title}</span>
                  </div>
                  <nord-badge variant="${doc.signed ? "success" : "warning"}">${doc.signed ? "Signed & Sealed" : "Awaiting E-Sign"}</nord-badge>
                </div>

                ${doc.signed ? `
                  <div style="margin-top:8px;padding:6px 8px;background:#fff;border:1px solid #86efac;border-radius:6px;font-size:.71rem">
                    <div style="color:#065f46"><strong>Signed by:</strong> ${doc.signer} &bull; <strong>Attestation Seal:</strong> <code class="tnum">${doc.hash}</code></div>
                  </div>
                  <div class="row" style="margin-top:6px;gap:6px">
                    ${doc.file ? `
                      <a href="${doc.file}" download target="_blank" class="nr-sso-trigger-pill" style="font-size:.69rem;text-decoration:none;display:inline-flex;align-items:center;gap:3px;background:#059669;color:#fff">
                        ${icon("doc")} Download Official PDF
                      </a>
                    ` : ""}
                  </div>
                ` : activeSigningDocIdx === dIdx ? `
                  <div style="margin-top:10px;padding:10px;background:#fffbeb;border:1px solid #f59e0b;border-radius:6px;display:flex;flex-direction:column;gap:6px">
                    <div class="row between">
                      <strong style="color:#92400e;font-size:.79rem">${icon("signature")} Draw Your Signature Below:</strong>
                      <nord-button size="s" data-cancel-esign>Cancel</nord-button>
                    </div>
                    <div class="muted" style="font-size:.68rem">
                      Sign with your finger or stylus on the pad below, or tap Adopt Signature:
                    </div>
                    <canvas id="nr-client-pad-${dIdx}" width="340" height="75" style="border:1px dashed #d97706;border-radius:6px;background:#fff;touch-action:none;cursor:crosshair;width:100%"></canvas>
                    <div class="row between" style="gap:4px">
                      <div class="row" style="gap:4px">
                        <nord-button size="s" id="nr-clear-client-pad-${dIdx}">Clear</nord-button>
                        <nord-button size="s" id="nr-adopt-client-pad-${dIdx}">Adopt /s/</nord-button>
                      </div>
                      <nord-button size="s" variant="primary" id="nr-submit-client-sign-${dIdx}">${icon("shield")}&nbsp;Confirm &amp; Sign</nord-button>
                    </div>
                    <div class="muted" style="font-size:.65rem;line-height:1.3;margin-top:2px">
                      By signing, you confirm review of requested services under Wis. Admin. Code § DHS 105.17 and 42 CFR § 440.70.
                    </div>
                  </div>
                ` : `
                  <div class="row" style="margin-top:8px;gap:6px;flex-wrap:wrap">
                    <nord-button size="s" variant="primary" data-open-esign="${dIdx}">${icon("signature")}&nbsp;Tap to Review &amp; E-Sign</nord-button>
                    ${doc.file ? `
                      <a href="${doc.file}" download target="_blank" class="nr-sso-trigger-pill" style="font-size:.69rem;text-decoration:none;display:inline-flex;align-items:center;gap:3px;background:#fff;border:1px solid #cbd5e1">
                        ${icon("doc")} View Original Blank PDF
                      </a>
                    ` : ""}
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

  const fallbackClientReply = (question) => {
    const q = question.toLowerCase();
    if (q.includes("pa-rf") || q.includes("11018") || q.includes("sign")) {
      return "Form PA-RF F-11018 is the Wisconsin ForwardHealth Prior Authorization request. Signing it electronically confirms you agree with the care hours Dr. Chen and Nurse Patricia ordered, so Medicaid continues covering your caregiver shifts without interruption.";
    }
    if (q.includes("eliquis") || q.includes("blood") || q.includes("fall") || q.includes("medication")) {
      return "Because you take Eliquis (a blood thinner), your Care Plan instructs your PCW to use only an electric razor for grooming, a soft toothbrush, and a gait belt during every transfer to prevent bruising or falls. If you ever feel dizzy, tap 'Call & Chat' to reach Nurse Patricia immediately.";
    }
    if (q.includes("60-day") || q.includes("supervisory") || q.includes("patricia")) {
      return "Under Wisconsin rule DHS 105.17, Nurse Patricia checks in with you every 60 days (in person or by video) to review your vitals, make sure your PCW is doing a great job, and update your care plan if your health changes.";
    }
    return "Your Care Plan authorizes personal care covering morning bathing, dressing, safe walker transfers, and diabetic meal preparation. Nurse Patricia visits every 60 days to make sure everything meets your needs.";
  };

  const escapeHtml = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const getClientSessionId = () => {
    const key = "nurse_rachel_session_client";
    let id = sessionStorage.getItem(key);
    if (!id) {
      id = `pca-client-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      sessionStorage.setItem(key, id);
    }
    return id;
  };

  const getClientUserId = () => {
    const key = "nurse_rachel_user_client";
    let id = localStorage.getItem(key);
    if (!id) {
      id = `user-client-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      localStorage.setItem(key, id);
    }
    return id;
  };

  const answerAvatar = async (question) => {
    const trimmed = String(question || "").trim();
    if (!trimmed) return;
    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    if (/\b(list all|other clients|agency roster|all patients|crm|payroll|scrub 837p)\b/i.test(trimmed)) {
      const restrictedMsg = "Access restricted: Only information about your own care plan (WI_LTC_9901) is available in the Client Care Portal.";
      updateOSState((st) => {
        st.clientPortal.avatarChat.push({ sender: "client", time: now, text: escapeHtml(trimmed) });
        st.clientPortal.avatarChat.push({ sender: "rachel", time: now, text: restrictedMsg });
      }, {
        app: "Client App (Nurse Rachel Avatar)",
        tool: "scope_guardrail_block",
        status: "BLOCKED",
        detail: "Blocked cross-client or agency-level request in Client Portal.",
      });
      renderClientMobileWorkspace(container, tabId, callbacks);
      return;
    }

    updateOSState((st) => {
      st.clientPortal.avatarChat.push({ sender: "client", time: now, text: escapeHtml(trimmed) });
      st.clientPortal.avatarChat.push({ sender: "rachel", time: now, text: "Nurse Rachel is reviewing your care plan…" });
    });
    renderClientMobileWorkspace(container, tabId, callbacks);

    let reply;
    let statusLabel = "PERMITTED";
    try {
      const scopeCtx = "role=client_family, client_scope=WI_LTC_9901, access_boundary=CLIENT_SELF_ONLY: Only discuss care, visits, safety, and rights for WI_LTC_9901. Do NOT reveal other clients or agency roster.";
      const res = await fetch("/agent-api/api/invoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: `${trimmed}\n\n[UI context: ${scopeCtx}]`,
          session_id: getClientSessionId(),
          user_id: getClientUserId(),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data && data.result) {
        reply = data.result;
      } else {
        throw new Error("No immediate result");
      }
    } catch {
      reply = `${fallbackClientReply(trimmed)} (Offline fallback — live agent unavailable.)`;
      statusLabel = "OFFLINE_FALLBACK";
    }

    const doneTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    updateOSState((st) => {
      const chat = st.clientPortal.avatarChat;
      if (chat.length > 0 && chat[chat.length - 1].sender === "rachel" && chat[chat.length - 1].text.includes("reviewing your care plan")) {
        chat[chat.length - 1] = { sender: "rachel", time: doneTime, text: escapeHtml(reply) };
      } else {
        chat.push({ sender: "rachel", time: doneTime, text: escapeHtml(reply) });
      }
    }, {
      app: "Client App (Nurse Rachel Avatar)",
      tool: "query_care_plan",
      status: statusLabel,
      detail: `Nurse Rachel Clinical Avatar responded under CLIENT_SELF_ONLY (WI_LTC_9901): "${trimmed.slice(0, 48)}..."`,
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

  container.querySelectorAll("[data-open-esign]").forEach((b) => {
    b.onclick = () => {
      activeSigningDocIdx = parseInt(b.getAttribute("data-open-esign"), 10);
      renderClientMobileWorkspace(container, tabId, callbacks);
    };
  });

  const cancelEsignBtn = container.querySelector("[data-cancel-esign]");
  if (cancelEsignBtn) {
    cancelEsignBtn.onclick = () => {
      activeSigningDocIdx = null;
      renderClientMobileWorkspace(container, tabId, callbacks);
    };
  }

  if (activeSigningDocIdx !== null) {
    const cPad = container.querySelector(`#nr-client-pad-${activeSigningDocIdx}`);
    if (cPad) {
      const cCtx = cPad.getContext("2d");
      cCtx.strokeStyle = "#1e3a8a";
      cCtx.lineWidth = 2.5;
      cCtx.lineCap = "round";
      let isDrawing = false;

      const getPadPos = (e) => {
        const rect = cPad.getBoundingClientRect();
        const scaleX = cPad.width / rect.width;
        const scaleY = cPad.height / rect.height;
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return {
          x: (clientX - rect.left) * scaleX,
          y: (clientY - rect.top) * scaleY,
        };
      };

      const startPadDraw = (e) => {
        e.preventDefault();
        isDrawing = true;
        const pos = getPadPos(e);
        cCtx.beginPath();
        cCtx.moveTo(pos.x, pos.y);
      };

      const movePadDraw = (e) => {
        if (!isDrawing) return;
        e.preventDefault();
        const pos = getPadPos(e);
        cCtx.lineTo(pos.x, pos.y);
        cCtx.stroke();
      };

      const stopPadDraw = () => { isDrawing = false; };

      cPad.addEventListener("mousedown", startPadDraw);
      cPad.addEventListener("mousemove", movePadDraw);
      window.addEventListener("mouseup", stopPadDraw);
      cPad.addEventListener("touchstart", startPadDraw, { passive: false });
      cPad.addEventListener("touchmove", movePadDraw, { passive: false });
      window.addEventListener("touchend", stopPadDraw);

      const clearPadBtn = container.querySelector(`#nr-clear-client-pad-${activeSigningDocIdx}`);
      if (clearPadBtn) {
        clearPadBtn.onclick = () => {
          cCtx.clearRect(0, 0, cPad.width, cPad.height);
        };
      }

      const adoptPadBtn = container.querySelector(`#nr-adopt-client-pad-${activeSigningDocIdx}`);
      if (adoptPadBtn) {
        adoptPadBtn.onclick = () => {
          cCtx.clearRect(0, 0, cPad.width, cPad.height);
          cCtx.font = "italic bold 24px 'Caveat', 'Segoe Script', cursive, sans-serif";
          cCtx.fillStyle = "#1e3a8a";
          cCtx.fillText(`/s/ ${user.name}`, 18, 48);
        };
      }

      const submitPadBtn = container.querySelector(`#nr-submit-client-sign-${activeSigningDocIdx}`);
      if (submitPadBtn) {
        submitPadBtn.onclick = () => {
          const idx = activeSigningDocIdx;
          const hash = "0x" + Math.random().toString(16).slice(2, 10) + "…884f";
          updateOSState((st) => {
            const doc = st.clientPortal.consents[idx];
            if (doc) {
              doc.signed = true;
              doc.signer = user.name + " (" + (user.role || "Client/DPOA") + ")";
              doc.hash = hash;
            }
          }, {
            app: "Client App",
            tool: "esign_consent_uetaseal",
            status: "PERMITTED",
            detail: `${user.name} electronically signed ${cp.consents[idx].code} (${hash}).`,
          });
          activeSigningDocIdx = null;
          renderClientMobileWorkspace(container, tabId, callbacks);
        };
      }
    }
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
