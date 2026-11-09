/* RN Companion Field Mobile App Workspaces (`workspace-rn.js`) */
import { visits } from "./fixtures.js";
import { icon } from "./icons.js";
import { getOSState, updateOSState } from "./os-state.js";
import { openAppSSOModal } from "./navbars.js";
import { renderTabScreenGallery, wireGalleryButtons } from "./workspace-common.js";

function showRnToast(msg, variant = "highlight") {
  const existing = document.getElementById("nr-rn-toast");
  if (existing) existing.remove();
  const toast = document.createElement("div");
  toast.id = "nr-rn-toast";
  toast.style.cssText = "position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:99999;max-width:92%;background:#1e293b;color:#f8fafc;padding:10px 14px;border-radius:8px;font-size:.76rem;box-shadow:0 8px 24px rgba(0,0,0,0.3);display:flex;align-items:center;gap:8px;border-left:4px solid var(--rachel-ai);animation:slideUp 0.25s ease;";
  toast.innerHTML = `<span>${variant === "danger" ? "⚠️" : variant === "success" ? "✅" : "ℹ️"}</span><span>${msg}</span>`;
  document.body.appendChild(toast);
  setTimeout(() => { if (toast.parentNode) toast.remove(); }, 3500);
}

/* ==========================================================================
 * 2. RN COMPANION FIELD MOBILE APP WORKSPACES
 * ========================================================================== */
export function renderRNMobileWorkspace(container, tabId, callbacks) {
  const s = getOSState();
  const user = s.auth.rn;
  const off = s.offlineState || { isOffline: false, pendingQueue: [], syncHistory: [] };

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

        <!-- Track 1: Offline PWA & Rural Background Sync Status Banner -->
        <nord-card padding="s" style="background:${off.isOffline ? "#fff8f6" : "#f0fdf4"};border:1px solid ${off.isOffline ? "var(--clock-warn)" : "#bbf7d0"}">
          <div class="row between" style="flex-wrap:wrap;gap:8px">
            <div style="display:flex;align-items:center;gap:6px">
              <span style="font-size:1rem">${off.isOffline ? "⚠️" : "📶"}</span>
              <div>
                <strong style="font-size:.78rem;color:${off.isOffline ? "#9a3412" : "#166534"}">
                  ${off.isOffline ? "RN Offline Enclave Active (Rural Dead-Zone)" : "RN Cellular Online (Verizon 5G UW)"}
                </strong>
                <div class="muted" style="font-size:.70rem">
                  ${off.isOffline ? "Vernon & Crawford County Hills · Bedside Assessments Cached Locally" : "Cloud Agency OS Sync Active · Sub-second Latency"}
                </div>
              </div>
            </div>
            <nord-button size="s" variant="${off.isOffline ? "primary" : "plain"}" id="nr-rn-toggle-offline-btn">
              ${off.isOffline ? "📶 Restore 5G & Sync" : "📡 Simulate Rural Dead-Zone"}
            </nord-button>
          </div>
        </nord-card>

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

  const offlineToggleBtn = container.querySelector("#nr-rn-toggle-offline-btn");
  if (offlineToggleBtn) {
    offlineToggleBtn.onclick = () => {
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      updateOSState((st) => {
        if (!st.offlineState) st.offlineState = { isOffline: false, pendingQueue: [], syncHistory: [] };
        st.offlineState.isOffline = !st.offlineState.isOffline;
        st.offlineState.networkStatus = st.offlineState.isOffline ? "offline_dead_zone" : "online";
        if (!st.offlineState.isOffline) st.offlineState.lastSyncTimestamp = now;
      }, {
        app: "RN Field App",
        tool: "toggle_rn_cellular_enclave",
        status: "PERMITTED",
        detail: `RN ${user.name} toggled connectivity to ${!off.isOffline ? "Rural Enclave" : "5G Online"}.`,
      });
      showRnToast(
        !off.isOffline
          ? "RN Rural Enclave Active. Assessments cached locally with offline cryptographic seal."
          : "RN 5G Restored. All bedside assessments and supervisory notes synced to Agency Desktop OS.",
        !off.isOffline ? "highlight" : "success"
      );
      renderRNMobileWorkspace(container, tabId, callbacks);
    };
  }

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

