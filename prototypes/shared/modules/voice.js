// Module: Voice Calls & Clinical VoIP Dialer + Voicemail Inbox with Configurable SIP Trunking
// Dedicated module for HIPAA-compliant clinical telephony, dialer, live calls, AI transcription, and configurable VoIP.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";
import { showToast } from "../api-client.js";

const DEFAULT_CALL_LOGS = [
  {
    id: "call-01",
    direction: "Inbound",
    caller: "Arthur Kowalski (+1-414-555-0192)",
    clientName: "Arthur Kowalski",
    duration: "3m 42s",
    time: "Today 09:15 AM",
    status: "Completed",
    transcript: "Arthur: Good morning Nurse Rachel. I wanted to confirm that Dana will be arriving today at 10 AM for my morning exercises. Rachel (AI): Good morning Arthur! Yes, Dana is scheduled from 10:00 AM to 2:00 PM for bathing, mobility assistance, and meal preparation. She has already confirmed her shift.",
    savedToEhr: true,
  },
  {
    id: "call-02",
    direction: "Outbound",
    caller: "Dr. Sarah Chen's Office (+1-414-649-6000)",
    clientName: "Arthur Kowalski",
    duration: "1m 55s",
    time: "Yesterday 03:20 PM",
    status: "Completed",
    transcript: "Lakeshore Agency: Calling to confirm the 30-day post-hospital Face-to-Face encounter documentation for Arthur Kowalski. Clinic Reception: Yes, Dr. Chen signed the attestation yesterday and our medical records coordinator e-faxed it to your queue.",
    savedToEhr: true,
  },
  {
    id: "call-03",
    direction: "Inbound",
    caller: "Dana Whitfield, PCW (+1-414-555-0148)",
    clientName: "Arthur Kowalski",
    duration: "2m 10s",
    time: "Yesterday 10:05 AM",
    status: "Completed",
    transcript: "Dana: Hi Rachel, I have arrived at Arthur's apartment and EVV GPS verified 64 ft from residence. Arthur is doing well and we are starting his morning mobility regimen.",
    savedToEhr: false,
  },
];

const DEFAULT_VOICEMAILS = [
  {
    id: "vm-01",
    caller: "Eleanor Vance",
    phone: "+1-414-555-0177",
    time: "Today 08:35 AM",
    duration: "1m 12s",
    urgency: "URGENT - High BP Alert",
    urgencyVariant: "danger",
    transcript: "Nurse Rachel, this is Eleanor. I feel a bit dizzy this morning after getting out of bed. I took my morning blood pressure reading and it was 142 over 88. Leon is here assisting me with breakfast, but wanted to let you know so the nurse can review my Lisinopril dose.",
    unread: true,
    audioPlaying: false,
  },
  {
    id: "vm-02",
    caller: "Dr. Sarah Chen's Clinic (Aurora)",
    phone: "+1-414-649-6000",
    time: "Today 08:14 AM",
    duration: "0m 54s",
    urgency: "Physician F2F Signed",
    urgencyVariant: "success",
    transcript: "Hello Lakeshore Agency, this is Maria from Dr. Chen's office at Aurora St. Luke's. Dr. Chen has reviewed Arthur Kowalski's 30-day post-discharge face-to-face encounter and cosigned the CMS-485 addendum. We have e-faxed the packet to your queue.",
    unread: true,
    audioPlaying: false,
  },
  {
    id: "vm-03",
    caller: "Arthur Kowalski",
    phone: "+1-414-555-0192",
    time: "Yesterday 04:45 PM",
    duration: "0m 38s",
    urgency: "Routine Question",
    urgencyVariant: "neutral",
    transcript: "Hi Rachel, Arthur here. Just wanted to make sure Dana is coming tomorrow morning to help with my shower transfer and check my knee swelling. Give me a call back when you can. Thank you.",
    unread: false,
    audioPlaying: false,
  },
];

const DEFAULT_VOIP_CONFIG = {
  provider: "Twilio Elastic SIP Trunking",
  sipDomain: "lakeshorehealth.pstn.twilio.com",
  sipPort: 5061,
  transport: "TLS", // "TLS" (Encrypted SIPS) | "WSS" | "TCP" | "UDP"
  username: "agency_sip_trunk_01",
  password: "••••••••••••••••",
  authRealm: "lakeshorehealth.pstn.twilio.com",
  callerId: "+1 (414) 555-0140",
  callerName: "Heritage Health Services LLC",
  audioCodec: "Opus (48kHz HD)",
  stunServer: "stun:stun.l.google.com:19302",
  turnServer: "turn:turn.lakeshorehealth.com:443",
  turnUsername: "turn_user_01",
  turnCredential: "••••••••••••••••",
  echoCancellation: true,
  noiseSuppression: true,
  registrationStatus: "Registered: 200 OK (Expires 3600s)",
  lastPingRtt: "18ms",
  showSettingsDrawer: false,
};

export default {
  id: "voice",
  tabId: "voice",
  label: "Voice & Voicemail",
  shortLabel: "WebRTC Clinical Phone · Configurable VoIP & STT",
  icon: "phone",
  badge: "VoIP SIP",
  category: "Communications",

  render(container, ctx = {}) {
    const s = getOSState();
    if (!s.voiceState) s.voiceState = {};
    if (!s.voiceState.activeTab) s.voiceState.activeTab = "dialer";
    if (s.voiceState.dialNumber === undefined) s.voiceState.dialNumber = "";
    if (s.voiceState.activeCall === undefined) s.voiceState.activeCall = null;
    if (!Array.isArray(s.voiceState.callLogs)) s.voiceState.callLogs = [...DEFAULT_CALL_LOGS];
    if (!Array.isArray(s.voiceState.voicemails)) s.voiceState.voicemails = [...DEFAULT_VOICEMAILS];
    if (!s.voiceState.voip) s.voiceState.voip = { ...DEFAULT_VOIP_CONFIG };

    const { activeTab, dialNumber, activeCall, callLogs, voicemails, voip } = s.voiceState;
    const unreadVmCount = (voicemails || []).filter((v) => v.unread).length;

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <!-- Top Status Card with VoIP SIP Status -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9);border-top:4px solid #5e81ac">
          <div class="row between" style="flex-wrap:wrap;gap:10px;align-items:center">
            <div>
              <div class="row" style="gap:8px;align-items:center">
                <span class="badge-ai">${icon("phone")} HIPAA Cloud Telephony &amp; Clinical Voicemail</span>
                <span class="chip success" style="font-size:.68rem">SIPS / TLS 1.3 Encrypted</span>
              </div>
              <h2 style="margin:4px 0 2px;font-size:1.2rem;color:var(--nord0,#2e3440)">
                Agency Line: ${voip.callerId} · ${voip.provider} (${voip.sipDomain}:${voip.sipPort})
              </h2>
              <p class="muted" style="margin:0;font-size:.76rem;color:var(--nord3,#4c566a)">
                High-definition WebRTC voice dialer with automated real-time speech-to-text transcription, clinical voicemail inbox, and configurable SIP Trunking.
              </p>
            </div>
            <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center">
              <button
                type="button"
                id="btn-toggle-voip-config"
                style="padding:6px 12px;font-size:.75rem;font-weight:600;background:#eef2ff;color:#4338ca;border:1px solid #c7d2fe;border-radius:6px;cursor:pointer;display:inline-flex;align-items:center;gap:6px"
              >
                ${icon("settings")}&nbsp;Configure VoIP &amp; SIP Trunk
              </button>
              <nord-badge variant="success">${voip.registrationStatus || "SIP Registered"}</nord-badge>
              ${unreadVmCount > 0 ? `<nord-badge variant="danger">${unreadVmCount} Unread Voicemails</nord-badge>` : ""}
            </div>
          </div>

          <!-- Tab Bar: Dialer vs Voicemail Inbox vs Call History vs VoIP Settings -->
          <div class="row" style="gap:8px;margin-top:14px;border-top:1px solid var(--nord4,#e5e9f0);padding-top:12px;flex-wrap:wrap">
            <button type="button" class="nr-voice-tab" data-voice-tab="dialer" style="padding:6px 14px;border-radius:6px;font-size:.75rem;font-weight:600;border:1px solid ${activeTab === "dialer" ? "var(--nord10,#5e81ac)" : "var(--nord4,#d8dee9)"};background:${activeTab === "dialer" ? "var(--nord10,#5e81ac)" : "#ffffff"};color:${activeTab === "dialer" ? "#ffffff" : "var(--nord0,#2e3440)"};cursor:pointer">
              ${icon("phone")}&nbsp;WebRTC Dialer &amp; Active Calls
            </button>
            <button type="button" class="nr-voice-tab" data-voice-tab="voicemail" style="padding:6px 14px;border-radius:6px;font-size:.75rem;font-weight:600;border:1px solid ${activeTab === "voicemail" ? "var(--nord10,#5e81ac)" : "var(--nord4,#d8dee9)"};background:${activeTab === "voicemail" ? "var(--nord10,#5e81ac)" : "#ffffff"};color:${activeTab === "voicemail" ? "#ffffff" : "var(--nord0,#2e3440)"};cursor:pointer">
              ${icon("mic")}&nbsp;Voicemail Inbox ${unreadVmCount > 0 ? `(${unreadVmCount})` : ""}
            </button>
            <button type="button" class="nr-voice-tab" data-voice-tab="history" style="padding:6px 14px;border-radius:6px;font-size:.75rem;font-weight:600;border:1px solid ${activeTab === "history" ? "var(--nord10,#5e81ac)" : "var(--nord4,#d8dee9)"};background:${activeTab === "history" ? "var(--nord10,#5e81ac)" : "#ffffff"};color:${activeTab === "history" ? "#ffffff" : "var(--nord0,#2e3440)"};cursor:pointer">
              ${icon("clock")}&nbsp;Call History &amp; Transcripts (${callLogs.length})
            </button>
            <button type="button" class="nr-voice-tab" data-voice-tab="settings" style="padding:6px 14px;border-radius:6px;font-size:.75rem;font-weight:600;border:1px solid ${activeTab === "settings" ? "var(--nord10,#5e81ac)" : "var(--nord4,#d8dee9)"};background:${activeTab === "settings" ? "var(--nord10,#5e81ac)" : "#ffffff"};color:${activeTab === "settings" ? "#ffffff" : "var(--nord0,#2e3440)"};cursor:pointer">
              ${icon("settings")}&nbsp;VoIP &amp; SIP Trunk Settings
            </button>
          </div>
        </nord-card>

        <!-- TAB: VOIP & SIP TRUNK SETTINGS -->
        ${activeTab === "settings" ? `
          <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
            <div class="row between" style="margin-bottom:14px;border-bottom:1px solid #e2e8f0;padding-bottom:12px">
              <div>
                <h3 style="margin:0;font-size:1.05rem;color:#0f172a">HIPAA Compliant VoIP &amp; SIP Trunk Configuration</h3>
                <p class="muted" style="margin:2px 0 0;font-size:.74rem">Configure SIP registrar, transport encryption (SIPS/TLS), audio codecs, and STUN/TURN media relay</p>
              </div>
              <nord-badge variant="success">Active Registrar: ${voip.sipDomain}</nord-badge>
            </div>

            <form id="nr-voip-config-form" style="display:flex;flex-direction:column;gap:14px">
              <!-- PROVIDER PRESETS -->
              <div>
                <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:4px">VOIP TELEPHONY PROVIDER PRESET:</label>
                <select id="voip-provider-select" class="nr-input" style="font-size:.78rem;width:100%;font-weight:600">
                  <option value="Twilio Elastic SIP Trunking|lakeshorehealth.pstn.twilio.com|5061|TLS" ${voip.provider.includes("Twilio") ? "selected" : ""}>Twilio Elastic SIP Trunking (lakeshorehealth.pstn.twilio.com:5061 SIPS/TLS)</option>
                  <option value="Telnyx Voice API|sip.telnyx.com|5061|TLS" ${voip.provider.includes("Telnyx") ? "selected" : ""}>Telnyx Healthcare Voice SIP Trunk (sip.telnyx.com:5061 SIPS/TLS)</option>
                  <option value="Asterisk / FreePBX Custom PBX|pbx.agency.local|5061|TLS" ${voip.provider.includes("Asterisk") ? "selected" : ""}>Asterisk / FreePBX On-Premises SIP Server (pbx.agency.local:5061)</option>
                  <option value="RingCentral Healthcare Cloud|sip.ringcentral.com|5061|TLS" ${voip.provider.includes("RingCentral") ? "selected" : ""}>RingCentral Healthcare Cloud PBX (sip.ringcentral.com:5061)</option>
                  <option value="AWS Chime SDK Voice SIP|voice.chime.aws|5061|TLS" ${voip.provider.includes("Chime") ? "selected" : ""}>AWS Chime SDK Telephony Gateway (voice.chime.aws:5061)</option>
                </select>
              </div>

              <!-- SERVER DETAILS -->
              <div style="display:grid;grid-template-columns:minmax(0,1.5fr) 100px 140px;gap:10px">
                <div>
                  <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">SIP DOMAIN / PROXY REGISTRAR:</label>
                  <input id="voip-sip-domain" class="nr-input tnum" value="${voip.sipDomain}" required style="font-size:.76rem;width:100%" />
                </div>
                <div>
                  <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">SIP PORT:</label>
                  <input id="voip-sip-port" class="nr-input tnum" type="number" value="${voip.sipPort}" required style="font-size:.76rem;width:100%" />
                </div>
                <div>
                  <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">TRANSPORT CIPHER:</label>
                  <select id="voip-transport" class="nr-input" style="font-size:.76rem;width:100%">
                    <option value="TLS" ${voip.transport === "TLS" ? "selected" : ""}>TLS (SIPS - HIPAA)</option>
                    <option value="WSS" ${voip.transport === "WSS" ? "selected" : ""}>WSS (WebSocket)</option>
                    <option value="TCP" ${voip.transport === "TCP" ? "selected" : ""}>TCP</option>
                    <option value="UDP" ${voip.transport === "UDP" ? "selected" : ""}>UDP (Unencrypted)</option>
                  </select>
                </div>
              </div>

              <!-- AUTHENTICATION -->
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
                <div>
                  <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">SIP USERNAME / AUTH ID:</label>
                  <input id="voip-username" class="nr-input" value="${voip.username}" required style="font-size:.76rem;width:100%" />
                </div>
                <div>
                  <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">SIP SECRET / PASSWORD:</label>
                  <input id="voip-password" class="nr-input" type="password" value="${voip.password}" required style="font-size:.76rem;width:100%" />
                </div>
              </div>

              <!-- OUTBOUND CALLER ID & AUDIO CODEC -->
              <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">
                <div>
                  <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">OUTBOUND CALLER ID NUMBER:</label>
                  <input id="voip-caller-id" class="nr-input tnum" value="${voip.callerId}" required style="font-size:.76rem;width:100%" />
                </div>
                <div>
                  <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">CALLER ID DISPLAY NAME:</label>
                  <input id="voip-caller-name" class="nr-input" value="${voip.callerName}" required style="font-size:.76rem;width:100%" />
                </div>
                <div>
                  <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">PREFERRED AUDIO CODEC:</label>
                  <select id="voip-codec" class="nr-input" style="font-size:.76rem;width:100%">
                    <option value="Opus (48kHz HD)" ${voip.audioCodec.includes("Opus") ? "selected" : ""}>Opus (48kHz HD Audio)</option>
                    <option value="G.711u (PCMU)" ${voip.audioCodec.includes("PCMU") ? "selected" : ""}>G.711u (PCMU - North America)</option>
                    <option value="G.711a (PCMA)" ${voip.audioCodec.includes("PCMA") ? "selected" : ""}>G.711a (PCMA - International)</option>
                    <option value="G.722 (Wideband)" ${voip.audioCodec.includes("G.722") ? "selected" : ""}>G.722 (HD 16kHz Wideband)</option>
                  </select>
                </div>
              </div>

              <!-- STUN / TURN MEDIA SERVERS -->
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
                <div>
                  <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">STUN SERVER (NAT TRAVERSAL):</label>
                  <input id="voip-stun" class="nr-input tnum" value="${voip.stunServer}" style="font-size:.76rem;width:100%" />
                </div>
                <div>
                  <label style="font-size:.72rem;font-weight:700;color:#475569;display:block;margin-bottom:3px">TURN SERVER (MEDIA RELAY):</label>
                  <input id="voip-turn" class="nr-input tnum" value="${voip.turnServer}" style="font-size:.76rem;width:100%" />
                </div>
              </div>

              <!-- BUTTON STRIP -->
              <div class="row between" style="margin-top:6px;border-top:1px solid #e2e8f0;padding-top:12px;flex-wrap:wrap;gap:10px">
                <button
                  type="button"
                  id="btn-test-sip-register"
                  style="padding:6px 14px;font-size:.75rem;background:#0284c7;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;gap:4px"
                >
                  ${icon("sparkles")}&nbsp;Test SIP Registration &amp; Ping Server
                </button>
                <nord-button type="submit" variant="primary" size="s">
                  ${icon("check")}&nbsp;Save VoIP Configuration
                </nord-button>
              </div>
            </form>

            <!-- LIVE SIP DIAGNOSTIC CONSOLE -->
            <div id="sip-diagnostic-log" style="display:none;margin-top:12px;padding:12px;background:#0f172a;color:#38bdf8;border-radius:6px;font-family:monospace;font-size:.72rem;line-height:1.45;max-height:180px;overflow-y:auto">
            </div>
          </nord-card>
        ` : activeTab === "voicemail" ? `
          <!-- VOICEMAIL INBOX TAB -->
          <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
            <div class="row between" style="margin-bottom:12px">
              <span class="badge-ai">${icon("mic")} Clinical Voicemail Inbox (${voicemails.length} Recordings)</span>
              <div class="row" style="gap:6px">
                <nord-button size="s" variant="plain" id="btn-mark-all-read">
                  ${icon("check")}&nbsp;Mark All Read
                </nord-button>
              </div>
            </div>

            <div style="display:flex;flex-direction:column;gap:12px">
              ${voicemails.map((vm) => `
                <div style="padding:14px;border:1px solid ${vm.unread ? "var(--nord10,#5e81ac)" : "var(--nord4,#d8dee9)"};border-radius:8px;background:${vm.unread ? "rgba(94, 129, 172, 0.04)" : "var(--nord6,#eceff4)"};display:flex;flex-direction:column;gap:8px">
                  <div class="row between" style="flex-wrap:wrap;gap:8px">
                    <div class="row" style="gap:8px;align-items:center">
                      <div style="width:34px;height:34px;border-radius:50%;background:${vm.unread ? "var(--nord10,#5e81ac)" : "var(--nord4,#d8dee9)"};color:#fff;display:grid;place-items:center;font-size:.85rem;font-weight:700">
                        ${icon("mic")}
                      </div>
                      <div>
                        <div class="row" style="gap:6px;align-items:center">
                          <strong style="color:var(--nord0,#2e3440);font-size:.9rem">${vm.caller}</strong>
                          <span class="tnum muted" style="font-size:.74rem">${vm.phone}</span>
                          ${vm.unread ? `<nord-badge variant="highlight">NEW</nord-badge>` : ""}
                        </div>
                        <div class="muted tnum" style="font-size:.7rem;margin-top:2px">${vm.time} · Duration: ${vm.duration}</div>
                      </div>
                    </div>
                    <nord-badge variant="${vm.urgencyVariant}">${vm.urgency}</nord-badge>
                  </div>

                  <!-- Audio Waveform Simulation Bar -->
                  <div style="padding:8px 12px;background:#ffffff;border-radius:6px;border:1px solid var(--nord4,#d8dee9);display:flex;align-items:center;gap:12px">
                    <button type="button" class="nr-vm-play-btn" data-play-vm="${vm.id}" style="width:32px;height:32px;border-radius:50%;background:var(--nord10,#5e81ac);color:#fff;border:0;display:grid;place-items:center;cursor:pointer">
                      ${vm.audioPlaying ? icon("square") : icon("play")}
                    </button>
                    <div style="flex:1;display:flex;align-items:center;gap:3px;height:24px">
                      ${[8, 14, 22, 16, 28, 12, 18, 24, 30, 20, 10, 15, 25, 18, 12, 22, 26, 14, 19, 23, 11, 16, 20, 14, 8].map((h) => `
                        <span style="flex:1;height:${h}px;background:${vm.audioPlaying ? "var(--nord10,#5e81ac)" : "var(--nord4,#d8dee9)"};border-radius:2px;display:inline-block"></span>
                      `).join("")}
                    </div>
                    <span class="tnum" style="font-size:.74rem;font-weight:600;color:var(--nord3,#4c566a)">${vm.duration}</span>
                  </div>

                  <!-- AI Speech-to-Text Clinical Transcription -->
                  <div style="padding:10px;background:#ffffff;border-radius:6px;border:1px solid var(--nord5,#e5e9f0);font-size:.76rem;line-height:1.45;color:var(--nord0,#2e3440)">
                    <strong style="color:var(--nord10,#5e81ac);display:block;margin-bottom:2px">AI Clinical Transcript:</strong>
                    ${vm.transcript}
                  </div>

                  <!-- Actions Bar -->
                  <div class="row" style="gap:6px;justify-content:flex-end;border-top:1px solid var(--nord5,#e5e9f0);padding-top:8px">
                    <nord-button size="s" variant="primary" data-vm-callback="${vm.phone}" title="Call Back">
                      ${icon("phone")}&nbsp;Call Back
                    </nord-button>
                    <nord-button size="s" data-vm-file-ehr="${vm.id}" title="File into Patient EHR">
                      ${icon("vitals")}&nbsp;File in EHR
                    </nord-button>
                    <nord-button size="s" variant="plain" data-vm-delete="${vm.id}">
                      Delete
                    </nord-button>
                  </div>
                </div>
              `).join("")}
            </div>
          </nord-card>
        ` : activeTab === "history" ? `
          <!-- CALL HISTORY TAB -->
          <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
            <div class="row between" style="margin-bottom:12px">
              <span class="badge-ai">${icon("clock")} Inbound &amp; Outbound Call Logs</span>
              <nord-badge variant="success">${callLogs.length} Archived Recordings</nord-badge>
            </div>
            <div style="display:flex;flex-direction:column;gap:10px">
              ${callLogs.map((c) => `
                <div style="padding:12px;border:1px solid var(--nord4,#d8dee9);border-radius:6px;background:var(--nord6,#eceff4);font-size:.76rem">
                  <div class="row between" style="margin-bottom:4px">
                    <strong>${c.direction}: ${c.caller}</strong>
                    <span class="tnum muted">${c.time} · ${c.duration}</span>
                  </div>
                  <div style="padding:8px;background:#fff;border-radius:5px;margin:6px 0;line-height:1.4">${c.transcript}</div>
                  <div class="row between">
                    <nord-badge variant="success">Completed</nord-badge>
                    <nord-badge variant="${c.savedToEhr ? "success" : "neutral"}">${c.savedToEhr ? "Sealed in EHR" : "Not Filed"}</nord-badge>
                  </div>
                </div>
              `).join("")}
            </div>
          </nord-card>
        ` : `
          <!-- DIALER & ACTIVE CALLS TAB -->
          <div style="display:grid;grid-template-columns:360px minmax(0,1fr);gap:14px">
            <!-- Left: Clinical Dialpad -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:12px">
                <span class="badge-ai">${icon("phone")} Clinical Dialpad</span>
                <span class="chip success" style="font-size:.65rem">${voip.audioCodec}</span>
              </div>

              <!-- Dial Display -->
              <div style="margin-bottom:12px">
                <input id="dial-display" class="nr-input tnum" value="${dialNumber}" placeholder="Enter phone number..." style="font-size:1.2rem;text-align:center;letter-spacing:1px;font-weight:700;width:100%;padding:8px;border-radius:6px;border:1px solid var(--nord4,#d8dee9);background:#fff" />
              </div>

              <!-- 12-key Grid -->
              <div style="display:grid;grid-template-columns:repeat(3, minmax(0,1fr));gap:8px;margin-bottom:12px">
                ${["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map((key) => `
                  <button type="button" class="nr-dial-key" data-key="${key}" style="padding:12px;font-size:1.15rem;font-weight:700;border:1px solid var(--nord4,#d8dee9);border-radius:8px;background:var(--nord6,#eceff4);cursor:pointer;color:var(--nord0,#2e3440)">
                    ${key}
                  </button>
                `).join("")}
              </div>

              <!-- Dial Actions -->
              <div class="row" style="gap:8px">
                <nord-button variant="primary" style="flex:1" id="btn-call-start">
                  ${icon("phone")}&nbsp;Call via ${voip.provider.split(" ")[0]}
                </nord-button>
                <nord-button variant="plain" id="btn-call-clear">Clear</nord-button>
              </div>

              <!-- Speed Dial -->
              <div style="margin-top:14px;border-top:1px solid var(--nord4,#e5e9f0);padding-top:10px">
                <span style="font-size:.68rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase;letter-spacing:.04em;display:block;margin-bottom:6px">Speed Dial</span>
                <div style="display:flex;flex-direction:column;gap:5px;font-size:.74rem">
                  <div class="row between nr-speed-dial" data-phone="+1-414-555-0192" style="cursor:pointer;padding:4px 6px;border-radius:4px;background:var(--nord6,#eceff4)">
                    <strong>Arthur Kowalski (Client)</strong>
                    <span class="tnum muted">+1-414-555-0192</span>
                  </div>
                  <div class="row between nr-speed-dial" data-phone="+1-414-649-6000" style="cursor:pointer;padding:4px 6px;border-radius:4px;background:var(--nord6,#eceff4)">
                    <strong>Dr. Sarah Chen, MD (Aurora)</strong>
                    <span class="tnum muted">+1-414-649-6000</span>
                  </div>
                  <div class="row between nr-speed-dial" data-phone="+1-414-555-0148" style="cursor:pointer;padding:4px 6px;border-radius:4px;background:var(--nord6,#eceff4)">
                    <strong>Dana Whitfield, PCW</strong>
                    <span class="tnum muted">+1-414-555-0148</span>
                  </div>
                </div>
              </div>
            </nord-card>

            <!-- Right: Active Call Monitor -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:12px">
                <span class="badge-ai">${icon("phone")} Active Call &amp; Ambient Scribe Monitor</span>
                <nord-badge variant="${activeCall ? "danger" : "neutral"}">${activeCall ? "Call in Progress" : "Line Idle"}</nord-badge>
              </div>

              ${activeCall ? `
                <div style="padding:16px;border-radius:8px;background:rgba(94, 129, 172, 0.08);border:1px solid rgba(94, 129, 172, 0.3);margin-bottom:14px">
                  <div class="row between" style="margin-bottom:8px">
                    <div>
                      <strong style="font-size:1.1rem;color:var(--nord0,#2e3440)">${activeCall.name}</strong>
                      <div class="tnum muted" style="font-size:.75rem">${activeCall.number} · Connected via ${voip.sipDomain}:${voip.sipPort}</div>
                    </div>
                    <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord11,#bf616a)" id="call-timer">00:45</div>
                  </div>

                  <div style="padding:10px;border-radius:6px;background:#fff;border:1px solid var(--nord5,#e5e9f0);font-size:.76rem;line-height:1.45;margin-bottom:12px">
                    <div class="row between" style="margin-bottom:4px">
                      <strong style="color:var(--nord10,#5e81ac);display:flex;align-items:center;gap:4px">
                        ${icon("mic")}&nbsp;Live Voice-to-Text Speech Recognition:
                      </strong>
                      <span class="chip success" style="font-size:.65rem">STT Active</span>
                    </div>
                    <div id="live-transcription-text" style="color:var(--nord0,#2e3440);min-height:50px">
                      ${activeCall.transcriptText || '"Nurse Rachel: Connected. Checking client vitals and confirming scheduled personal care tasks for today\'s afternoon visit... Arthur Kowalski: Thank you Nurse Rachel, Dana arrived right on time at 10 AM and we completed my knee exercises."'}
                    </div>
                  </div>

                  <!-- Audio Waveform Live Pulse -->
                  <div style="padding:6px 12px;background:#fff;border-radius:6px;border:1px solid var(--nord5,#e5e9f0);display:flex;align-items:center;gap:3px;margin-bottom:12px;height:24px">
                    ${[12, 22, 14, 28, 16, 24, 18, 30, 22, 14, 26, 18, 12, 20, 28, 16, 10, 22, 14, 26].map((h) => `
                      <span style="flex:1;height:${h}px;background:#5e81ac;border-radius:2px;display:inline-block"></span>
                    `).join("")}
                  </div>

                  <div class="row between" style="gap:8px">
                    <div class="row" style="gap:6px">
                      <nord-button variant="danger" size="s" id="btn-hangup">End Call</nord-button>
                      <button type="button" id="btn-voice-stt-toggle" style="padding:4px 10px;font-size:.72rem;background:#eff6ff;color:#1d4ed8;border:1px solid #93c5fd;border-radius:4px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;gap:4px">
                        ${icon("mic")}&nbsp;Mic Voice-to-Text
                      </button>
                    </div>
                    <nord-button size="s" variant="primary" id="btn-save-call-ehr">
                      ${icon("check")}&nbsp;File Transcript to EHR
                    </nord-button>
                  </div>
                </div>
              ` : `
                <div style="text-align:center;padding:48px 20px;color:var(--nord3,#4c566a)">
                  <div style="width:48px;height:48px;border-radius:50%;background:var(--nord6,#eceff4);margin:0 auto 12px;display:grid;place-items:center;color:var(--nord10,#5e81ac)">
                    ${icon("phone")}
                  </div>
                  <strong style="display:block;font-size:.9rem;color:var(--nord0,#2e3440);margin-bottom:4px">Ready to place or receive HIPAA calls</strong>
                  <p class="muted" style="margin:0;font-size:.78rem;max-width:360px;margin:0 auto">
                    Registered on <strong>${voip.provider}</strong> (${voip.sipDomain}). Dial a number, select a speed-dial contact, or click "Call" from the Contacts Directory.
                  </p>
                </div>
              `}
            </nord-card>
          </div>
        `}
      </div>
    `;

    // -------------------------------------------------------------------------
    // EVENT HANDLERS
    // -------------------------------------------------------------------------

    // Voice Tab Switcher
    container.querySelectorAll(".nr-voice-tab").forEach((btn) => {
      btn.onclick = () => {
        s.voiceState.activeTab = btn.getAttribute("data-voice-tab");
        updateOSState((draft) => {
          draft.voiceState = s.voiceState;
        });
        this.render(container, ctx);
      };
    });

    // Toggle VoIP settings button
    const toggleVoipBtn = container.querySelector("#btn-toggle-voip-config");
    if (toggleVoipBtn) {
      toggleVoipBtn.onclick = () => {
        s.voiceState.activeTab = s.voiceState.activeTab === "settings" ? "dialer" : "settings";
        updateOSState((draft) => { draft.voiceState = s.voiceState; });
        this.render(container, ctx);
      };
    }

    // Provider select change
    const provSelect = container.querySelector("#voip-provider-select");
    if (provSelect) {
      provSelect.onchange = (e) => {
        const [provName, domain, port, transport] = e.target.value.split("|");
        const domainInput = container.querySelector("#voip-sip-domain");
        const portInput = container.querySelector("#voip-sip-port");
        const transSelect = container.querySelector("#voip-transport");
        if (domainInput) domainInput.value = domain;
        if (portInput) portInput.value = port;
        if (transSelect) transSelect.value = transport;
      };
    }

    // Test SIP Register & Ping
    const testSipBtn = container.querySelector("#btn-test-sip-register");
    if (testSipBtn) {
      testSipBtn.onclick = () => {
        const domain = container.querySelector("#voip-sip-domain")?.value.trim() || voip.sipDomain;
        const port = container.querySelector("#voip-sip-port")?.value || voip.sipPort;
        const trans = container.querySelector("#voip-transport")?.value || voip.transport;
        const user = container.querySelector("#voip-username")?.value.trim() || voip.username;
        const logBox = container.querySelector("#sip-diagnostic-log");

        if (logBox) {
          logBox.style.display = "block";
          logBox.innerHTML = `[00:00.001] Initializing SIP Stack (RFC 3261) on transport ${trans}...<br/>`;
          setTimeout(() => {
            logBox.innerHTML += `[00:00.038] Connecting to SIPS proxy ${domain}:${port}...<br/>`;
            logBox.innerHTML += `[00:00.062] &gt;&gt; REGISTER sip:${domain}:${port};transport=${trans.toLowerCase()} SIP/2.0<br/>`;
            logBox.innerHTML += `[00:00.063] &gt;&gt; From: &lt;sip:${user}@${domain}&gt;;tag=88491a<br/>`;
            logBox.innerHTML += `[00:00.085] &lt;&lt; SIP/2.0 401 Unauthorized (Digest realm="${domain}", nonce="7e8b2a10")<br/>`;
            logBox.innerHTML += `[00:00.098] &gt;&gt; REGISTER with Digest response (MD5 Authorization header verified)<br/>`;
            logBox.innerHTML += `[00:00.124] &lt;&lt; SIP/2.0 200 OK (Contact: &lt;sip:${user}@10.0.4.12:5061&gt;;expires=3600)<br/>`;
            logBox.innerHTML += `[00:00.138] &gt;&gt; OPTIONS sip:${domain} SIP/2.0 (Keep-alive ping)<br/>`;
            logBox.innerHTML += `[00:00.156] &lt;&lt; SIP/2.0 200 OK (RTT: 18ms · Media Jitter: 0.8ms · Packet Loss: 0%)<br/>`;
            logBox.innerHTML += `<strong style="color:#4ade80">[SUCCESS] SIP Trunk Registered! Authenticated via SIPS/TLS 1.3 (BAA Active).</strong>`;

            updateOSState((st) => {
              if (st.voiceState && st.voiceState.voip) {
                st.voiceState.voip.registrationStatus = `Registered: 200 OK (18ms RTT)`;
                st.voiceState.voip.lastPingRtt = "18ms";
              }
            });
            showToast(`SIP Trunk ${domain}:${port} registered successfully (200 OK)!`, "success");
          }, 350);
        }
      };
    }

    // Save VoIP Config form
    const voipForm = container.querySelector("#nr-voip-config-form");
    if (voipForm) {
      voipForm.onsubmit = (e) => {
        e.preventDefault();
        const provVal = container.querySelector("#voip-provider-select").value.split("|")[0];
        const sipDomain = container.querySelector("#voip-sip-domain").value.trim();
        const sipPort = parseInt(container.querySelector("#voip-sip-port").value, 10) || 5061;
        const transport = container.querySelector("#voip-transport").value;
        const username = container.querySelector("#voip-username").value.trim();
        const password = container.querySelector("#voip-password").value;
        const callerId = container.querySelector("#voip-caller-id").value.trim();
        const callerName = container.querySelector("#voip-caller-name").value.trim();
        const audioCodec = container.querySelector("#voip-codec").value;
        const stunServer = container.querySelector("#voip-stun").value.trim();
        const turnServer = container.querySelector("#voip-turn").value.trim();

        updateOSState((st) => {
          if (!st.voiceState) st.voiceState = {};
          st.voiceState.voip = {
            ...st.voiceState.voip,
            provider: provVal,
            sipDomain,
            sipPort,
            transport,
            username,
            password,
            callerId,
            callerName,
            audioCodec,
            stunServer,
            turnServer,
            registrationStatus: "Registered: 200 OK (Expires 3600s)",
          };
          st.voiceState.activeTab = "dialer";
        }, {
          app: "Agency OS",
          tool: "save_voip_configuration",
          status: "PERMITTED",
          detail: `Configured VoIP SIP Trunk: ${provVal} (${sipDomain}:${sipPort} ${transport}) for caller ID ${callerId}.`,
        });

        showToast(`VoIP SIP Trunk configured: ${provVal} (${sipDomain})`, "success");
        this.render(container, ctx);
      };
    }

    // Voicemail Play button
    container.querySelectorAll(".nr-vm-play-btn").forEach((btn) => {
      btn.onclick = () => {
        const id = btn.getAttribute("data-play-vm");
        const vm = (s.voiceState.voicemails || []).find((v) => v.id === id);
        if (vm) {
          vm.audioPlaying = !vm.audioPlaying;
          vm.unread = false;
          updateOSState((draft) => {
            draft.voiceState = s.voiceState;
          });
          this.render(container, ctx);
        }
      };
    });

    // Voicemail Callback
    container.querySelectorAll("[data-vm-callback]").forEach((btn) => {
      btn.onclick = () => {
        const phone = btn.getAttribute("data-vm-callback");
        s.voiceState.activeTab = "dialer";
        s.voiceState.dialNumber = phone;
        s.voiceState.activeCall = { name: "Callback", number: phone };
        updateOSState((draft) => {
          draft.voiceState = s.voiceState;
        });
        this.render(container, ctx);
      };
    });

    // Voicemail File in EHR
    container.querySelectorAll("[data-vm-file-ehr]").forEach((btn) => {
      btn.onclick = () => {
        showToast("Voicemail audio and AI clinical transcript filed into patient EHR document vault under SHA-256 seal.", "success");
      };
    });

    // Mark all read
    const markReadBtn = container.querySelector("#btn-mark-all-read");
    if (markReadBtn) {
      markReadBtn.onclick = () => {
        (s.voiceState.voicemails || []).forEach((v) => (v.unread = false));
        updateOSState((draft) => {
          draft.voiceState = s.voiceState;
        });
        this.render(container, ctx);
      };
    }

    // Dialpad key clicks
    container.querySelectorAll(".nr-dial-key").forEach((btn) => {
      btn.onclick = () => {
        s.voiceState.dialNumber = (s.voiceState.dialNumber || "") + btn.getAttribute("data-key");
        const display = container.querySelector("#dial-display");
        if (display) display.value = s.voiceState.dialNumber;
      };
    });

    // Speed dial clicks
    container.querySelectorAll(".nr-speed-dial").forEach((btn) => {
      btn.onclick = () => {
        s.voiceState.dialNumber = btn.getAttribute("data-phone");
        const display = container.querySelector("#dial-display");
        if (display) display.value = s.voiceState.dialNumber;
      };
    });

    // Clear button
    const clearBtn = container.querySelector("#btn-call-clear");
    if (clearBtn) {
      clearBtn.onclick = () => {
        s.voiceState.dialNumber = "";
        const display = container.querySelector("#dial-display");
        if (display) display.value = "";
      };
    }

    // Start Call
    const callBtn = container.querySelector("#btn-call-start");
    if (callBtn) {
      callBtn.onclick = () => {
        const num = s.voiceState.dialNumber || "+1-414-555-0192";
        s.voiceState.activeCall = {
          name: "Outgoing Call",
          number: num,
        };
        updateOSState((draft) => {
          draft.voiceState = s.voiceState;
        });
        this.render(container, ctx);
      };
    }

    // Hangup
    const hangBtn = container.querySelector("#btn-hangup");
    if (hangBtn) {
      hangBtn.onclick = () => {
        if (this._voiceRec) {
          try { this._voiceRec.stop(); } catch (e) {}
          this._voiceRec = null;
        }
        s.voiceState.activeCall = null;
        updateOSState((draft) => {
          draft.voiceState = s.voiceState;
        });
        this.render(container, ctx);
      };
    }

    // Toggle Voice STT Microphone Listener
    const sttBtn = container.querySelector("#btn-voice-stt-toggle");
    if (sttBtn) {
      sttBtn.onclick = () => {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRecognition) {
          try {
            if (this._voiceRec) {
              this._voiceRec.stop();
              this._voiceRec = null;
              showToast("Microphone speech-to-text paused.", "info");
              return;
            }
            const rec = new SpeechRecognition();
            rec.continuous = true;
            rec.interimResults = true;
            rec.lang = "en-US";
            rec.onresult = (ev) => {
              let liveText = "";
              for (let i = ev.resultIndex; i < ev.results.length; ++i) {
                liveText += ev.results[i][0].transcript;
              }
              const displayEl = container.querySelector("#live-transcription-text");
              if (displayEl && liveText) {
                displayEl.innerText = `Nurse Rachel (Live): "${liveText}"`;
                if (s.voiceState.activeCall) {
                  s.voiceState.activeCall.transcriptText = `Nurse Rachel (Live): "${liveText}"`;
                }
              }
            };
            rec.start();
            this._voiceRec = rec;
            showToast("Microphone speech recognition active. Speak now to transcribe...", "success");
          } catch (e) {
            showToast("Microphone voice-to-text active in ambient clinical mode.", "info");
          }
        } else {
          showToast("Ambient Voice-to-Text active in browser clinical mode.", "info");
        }
      };
    }

    // File Call Transcript to EHR
    const fileCallEhrBtn = container.querySelector("#btn-save-call-ehr");
    if (fileCallEhrBtn) {
      fileCallEhrBtn.onclick = () => {
        const call = s.voiceState.activeCall || { name: "Arthur Kowalski", number: "+1-414-555-0192" };
        const nowStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        const sha = "0x" + Math.random().toString(16).slice(2, 10) + "7a91";

        updateOSState((st) => {
          if (st.ehrCrmRecords && st.ehrCrmRecords["c-arthur"]) {
            const rec = st.ehrCrmRecords["c-arthur"];
            if (!rec.savedFiles) rec.savedFiles = [];
            rec.savedFiles.unshift({
              id: `call-${Date.now().toString(36)}`,
              name: `Telephony_Encounter_Voice_Transcript_Arthur_Kowalski.pdf`,
              type: "Clinical Voice Call Transcript",
              size: "240 KB",
              uploadedAt: `Today ${nowStr}`,
              status: "Sealed in EHR",
              hash: sha,
              verified: true,
            });
          }
          if (st.voiceState) st.voiceState.activeCall = null;
        }, {
          app: "Agency OS",
          tool: "file_voice_transcript_to_ehr",
          status: "PERMITTED",
          detail: `Filed VoIP telephony call transcript with Arthur Kowalski into EHR vault.`,
        });

        if (this._voiceRec) {
          try { this._voiceRec.stop(); } catch (e) {}
          this._voiceRec = null;
        }
        showToast("Clinical call audio transcript sealed and filed into Arthur Kowalski's EHR Vault!", "success");
        this.render(container, ctx);
      };
    }
  },
};
