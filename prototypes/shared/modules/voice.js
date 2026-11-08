// Module: Voice Calls & Clinical VoIP Dialer + Voicemail Inbox
// Dedicated module for HIPAA-compliant clinical telephony, dialer, live calls, AI transcription, and Voicemail inbox.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";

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

export default {
  id: "voice",
  tabId: "voice",
  label: "Voice & Voicemail",
  shortLabel: "WebRTC Clinical Phone · Dialer, Calls & Voicemail Inbox",
  icon: "phone",
  badge: "Voicemail",
  category: "Communications",
  render(container, ctx = {}) {
    const s = getOSState();
    if (!s.voiceState) {
      s.voiceState = {
        activeTab: "dialer", // "dialer" | "voicemail" | "history"
        dialNumber: "",
        activeCall: null,
        callLogs: [...DEFAULT_CALL_LOGS],
        voicemails: [...DEFAULT_VOICEMAILS],
      };
    }

    const { activeTab, dialNumber, activeCall, callLogs, voicemails } = s.voiceState;
    const unreadVmCount = (voicemails || []).filter((v) => v.unread).length;

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <!-- Top Status Card -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
          <div class="row between" style="flex-wrap:wrap;gap:10px">
            <div>
              <span class="badge-ai">${icon("phone")} HIPAA Cloud Telephony &amp; Clinical Voicemail</span>
              <h2 style="margin:4px 0 2px;font-size:1.25rem;color:var(--nord0,#2e3440)">
                Agency Line: +1 (414) 555-0140 · Twilio SIP Trunk with Signed BAA
              </h2>
              <p class="muted" style="margin:0;font-size:.78rem;color:var(--nord3,#4c566a)">
                High-definition WebRTC voice dialer with automated real-time speech-to-text transcription, clinical voicemail inbox, and instant EHR vault attachment.
              </p>
            </div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              <nord-badge variant="success">VoIP Line Active</nord-badge>
              ${unreadVmCount > 0 ? `<nord-badge variant="danger">${unreadVmCount} Unread Voicemails</nord-badge>` : ""}
              <nord-badge variant="highlight">Ambient Call Transcription</nord-badge>
            </div>
          </div>

          <!-- Tab Bar: Dialer vs Voicemail Inbox vs Call History -->
          <div class="row" style="gap:8px;margin-top:14px;border-top:1px solid var(--nord4,#e5e9f0);padding-top:12px">
            <button type="button" class="nr-voice-tab" data-voice-tab="dialer" style="padding:6px 14px;border-radius:6px;font-size:.75rem;font-weight:600;border:1px solid ${activeTab === "dialer" ? "var(--nord10,#5e81ac)" : "var(--nord4,#d8dee9)"};background:${activeTab === "dialer" ? "var(--nord10,#5e81ac)" : "#ffffff"};color:${activeTab === "dialer" ? "#ffffff" : "var(--nord0,#2e3440)"};cursor:pointer">
              ${icon("phone")}&nbsp;WebRTC Dialer &amp; Active Calls
            </button>
            <button type="button" class="nr-voice-tab" data-voice-tab="voicemail" style="padding:6px 14px;border-radius:6px;font-size:.75rem;font-weight:600;border:1px solid ${activeTab === "voicemail" ? "var(--nord10,#5e81ac)" : "var(--nord4,#d8dee9)"};background:${activeTab === "voicemail" ? "var(--nord10,#5e81ac)" : "#ffffff"};color:${activeTab === "voicemail" ? "#ffffff" : "var(--nord0,#2e3440)"};cursor:pointer">
              ${icon("mic")}&nbsp;Voicemail Inbox ${unreadVmCount > 0 ? `(${unreadVmCount})` : ""}
            </button>
            <button type="button" class="nr-voice-tab" data-voice-tab="history" style="padding:6px 14px;border-radius:6px;font-size:.75rem;font-weight:600;border:1px solid ${activeTab === "history" ? "var(--nord10,#5e81ac)" : "var(--nord4,#d8dee9)"};background:${activeTab === "history" ? "var(--nord10,#5e81ac)" : "#ffffff"};color:${activeTab === "history" ? "#ffffff" : "var(--nord0,#2e3440)"};cursor:pointer">
              ${icon("clock")}&nbsp;Call History &amp; Transcripts (${callLogs.length})
            </button>
          </div>
        </nord-card>

        ${
          activeTab === "voicemail"
            ? `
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
        `
            : activeTab === "history"
            ? `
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
        `
            : `
          <!-- DIALER & ACTIVE CALLS TAB -->
          <div style="display:grid;grid-template-columns:360px minmax(0,1fr);gap:14px">
            <!-- Left: Clinical Dialpad -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:12px">
                <span class="badge-ai">${icon("phone")} Clinical Dialpad</span>
                <nord-badge variant="neutral">WebRTC Ready</nord-badge>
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
                <button type="button" id="btn-call-start" style="flex:1;padding:10px;border-radius:8px;border:0;background:var(--nord14,#a3be8c);color:#fff;font-weight:700;font-size:.9rem;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px">
                  ${icon("phone")}&nbsp;Call
                </button>
                <button type="button" id="btn-call-clear" style="padding:10px 14px;border-radius:8px;border:1px solid var(--nord4,#d8dee9);background:#ffffff;font-weight:700;cursor:pointer">
                  Clear
                </button>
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

              ${
                activeCall
                  ? `
                <div style="padding:16px;border-radius:8px;background:rgba(94, 129, 172, 0.08);border:1px solid rgba(94, 129, 172, 0.3);margin-bottom:14px">
                  <div class="row between" style="margin-bottom:8px">
                    <div>
                      <strong style="font-size:1.1rem;color:var(--nord0,#2e3440)">${activeCall.name}</strong>
                      <div class="tnum muted" style="font-size:.75rem">${activeCall.number}</div>
                    </div>
                    <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord11,#bf616a)" id="call-timer">00:45</div>
                  </div>

                  <div style="padding:10px;border-radius:6px;background:#fff;border:1px solid var(--nord5,#e5e9f0);font-size:.76rem;line-height:1.45;margin-bottom:12px">
                    <strong style="color:var(--nord10,#5e81ac);display:block;margin-bottom:4px">Live Scribe Transcription:</strong>
                    <div id="live-transcription-text">"Nurse Rachel connected. Checking client vitals and confirming scheduled personal care tasks for today's afternoon visit..."</div>
                  </div>

                  <div class="row" style="gap:8px">
                    <nord-button variant="danger" size="s" id="btn-hangup">End Call</nord-button>
                    <nord-button size="s" id="btn-mute">Mute</nord-button>
                    <nord-button size="s" id="btn-save-ehr">File to EHR</nord-button>
                  </div>
                </div>
              `
                  : `
                <div style="text-align:center;padding:48px 20px;color:var(--nord3,#4c566a)">
                  <div style="width:48px;height:48px;border-radius:50%;background:var(--nord6,#eceff4);margin:0 auto 12px;display:grid;place-items:center;color:var(--nord10,#5e81ac)">
                    ${icon("phone")}
                  </div>
                  <strong style="display:block;font-size:.9rem;color:var(--nord0,#2e3440);margin-bottom:4px">Ready to place or receive HIPAA calls</strong>
                  <p class="muted" style="margin:0;font-size:.78rem;max-width:360px;margin:0 auto">
                    Dial a number, select a speed-dial contact, or click "Call" from the Contacts Directory to initiate a call.
                  </p>
                </div>
              `
              }
            </nord-card>
          </div>
        `
        }
      </div>
    `;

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
        const id = btn.getAttribute("data-vm-file-ehr");
        alert("Voicemail audio and AI clinical transcript filed into patient EHR document vault under SHA-256 seal.");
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
        s.voiceState.activeCall = null;
        updateOSState((draft) => {
          draft.voiceState = s.voiceState;
        });
        this.render(container, ctx);
      };
    }
  },
};
