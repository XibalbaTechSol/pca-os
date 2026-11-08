// Module: Video Calls & Telehealth Suite
// Dedicated module for HIPAA-compliant RN supervisory tele-exams and care conferences.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";

const DEFAULT_SESSIONS = [
  {
    id: "vid-01",
    title: "60-Day RN Supervisory Tele-Exam",
    client: "Arthur Kowalski",
    participants: "Arthur Kowalski (Client), Dana Whitfield (PCW), Rachel Green (RN)",
    scheduledFor: "Today 02:00 PM",
    status: "Ready to Join",
    inProgress: false,
  },
  {
    id: "vid-02",
    title: "Wound Assessment Virtual Consult",
    client: "Eleanor Vance",
    participants: "Eleanor Vance (Client), Rachel Green (RN)",
    scheduledFor: "Tomorrow 10:30 AM",
    status: "Upcoming",
    inProgress: false,
  },
];

export default {
  id: "video",
  tabId: "video",
  label: "Video Calls",
  shortLabel: "Telehealth Suite · RN Supervision & Care Team Calls",
  icon: "video",
  badge: "WebRTC",
  category: "Communications",
  render(container, ctx = {}) {
    const s = getOSState();
    if (!s.videoState) {
      s.videoState = {
        sessions: [...DEFAULT_SESSIONS],
        activeRoom: null,
        capturedSnapshots: 2,
      };
    }

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <!-- Top Status Card -->
        <nord-card padding="m">
          <div class="row between" style="flex-wrap:wrap;gap:10px">
            <div>
              <span class="badge-ai">${icon("video")} HIPAA Compliant Telehealth Video Suite</span>
              <h2 style="margin:4px 0 2px;font-size:1.2rem">
                Encrypted Peer-to-Peer WebRTC · DHS 105.17 RN Tele-Supervision
              </h2>
              <p class="muted" style="margin:0;font-size:.78rem">
                High-definition clinical video conferences with real-time screen sharing of Care Plans, in-call photographic capture of wound healing progress, and live e-signature execution.
              </p>
            </div>
            <div class="row" style="gap:8px">
              <nord-badge variant="success">HD Video Engine Online</nord-badge>
              <nord-badge variant="highlight">256-bit AES Media Stream</nord-badge>
            </div>
          </div>
        </nord-card>

        ${s.videoState.activeRoom ? `
          <!-- Active Video Telehealth Room -->
          <nord-card padding="m" style="background:#0f172a;color:#fff;border-radius:10px;border:1px solid #334155">
            <div class="row between" style="margin-bottom:12px;border-bottom:1px solid #1e293b;padding-bottom:10px">
              <div class="row" style="gap:8px">
                <span class="badge-ai" style="background:#ef4444;color:#fff;animation:pulse 2s infinite">● LIVE TELEHEALTH ROOM</span>
                <strong style="font-size:1.05rem;color:#f8fafc">${s.videoState.activeRoom.title}</strong>
              </div>
              <nord-button id="btn-leave-video" variant="danger" size="s">End Video Consultation</nord-button>
            </div>

            <div style="display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:14px">
              <!-- Main Remote Video Viewport -->
              <div style="position:relative;background:#1e293b;border-radius:8px;min-height:380px;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;border:1px solid #475569">
                <!-- Video Avatar Simulation -->
                <div style="text-align:center">
                  <div style="width:100px;height:100px;border-radius:50%;background:#3b82f6;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:2.2rem;font-weight:700;margin-bottom:10px;box-shadow:0 0 25px rgba(59,130,246,0.5)">
                    AK
                  </div>
                  <div style="font-weight:600;font-size:1rem;color:#f8fafc">${s.videoState.activeRoom.client}</div>
                  <div class="muted" style="color:#94a3b8;font-size:.78rem">Remote Patient Video Stream · 1080p 60fps · Latency 18ms</div>
                </div>

                <!-- Self PIP Viewport -->
                <div style="position:absolute;bottom:14px;right:14px;width:120px;height:85px;background:#334155;border-radius:6px;border:2px solid #6366f1;display:flex;flex-direction:column;align-items:center;justify-content:center">
                  <span style="font-size:.68rem;color:#e2e8f0;font-weight:600">Rachel Green, RN</span>
                  <span style="font-size:.6rem;color:#a5b4fc">Self View (1080p)</span>
                </div>

                <!-- In-Call Floating Control Bar -->
                <div style="position:absolute;bottom:14px;left:50%;transform:translateX(-50%);display:flex;gap:8px;background:rgba(15,23,42,0.85);backdrop-filter:blur(8px);padding:6px 12px;border-radius:999px;border:1px solid #334155">
                  <nord-button size="s" variant="plain" style="color:#fff">${icon("mic")}&nbsp;Mute</nord-button>
                  <nord-button size="s" variant="plain" style="color:#fff">${icon("video")}&nbsp;Camera</nord-button>
                  <nord-button size="s" variant="plain" id="btn-snap-photo" style="color:#60a5fa">${icon("spark")}&nbsp;Capture Photo</nord-button>
                  <nord-button size="s" variant="plain" style="color:#fff">${icon("doc")}&nbsp;Share Care Plan</nord-button>
                </div>
              </div>

              <!-- Right: Telehealth Clinical Checklist & Scribe Notes -->
              <div style="background:#1e293b;border-radius:8px;padding:14px;border:1px solid #334155;display:flex;flex-direction:column;justify-content:space-between">
                <div>
                  <strong style="font-size:.82rem;color:#f8fafc;display:block;margin-bottom:8px">Supervisory Examination Checklist:</strong>
                  <div style="display:flex;flex-direction:column;gap:6px;font-size:.74rem;color:#cbd5e1">
                    <label style="display:flex;align-items:center;gap:6px"><input type="checkbox" checked /> Patient identity &amp; location verified</label>
                    <label style="display:flex;align-items:center;gap:6px"><input type="checkbox" checked /> PCW Dana Whitfield present in home</label>
                    <label style="display:flex;align-items:center;gap:6px"><input type="checkbox" checked /> Mobility &amp; transfer technique evaluated</label>
                    <label style="display:flex;align-items:center;gap:6px"><input type="checkbox" /> Skin integrity / pressure sore check</label>
                    <label style="display:flex;align-items:center;gap:6px"><input type="checkbox" /> Patient satisfaction with care hours</label>
                  </div>

                  <div style="margin-top:14px">
                    <strong style="font-size:.78rem;color:#f8fafc;display:block;margin-bottom:4px">RN Clinical Observation:</strong>
                    <textarea class="nr-input" rows="4" style="font-size:.74rem;width:100%;background:#0f172a;color:#f8fafc;border-color:#334155">Arthur demonstrated good bilateral lower extremity strength during assisted stand transfer. PCW Dana followed proper ergonomic transfer protocols with zero gait instability.</textarea>
                  </div>
                </div>

                <nord-button variant="primary" size="s" id="btn-save-telehealth-ehr" style="width:100%;margin-top:10px">
                  ${icon("check")}&nbsp;Seal Tele-Exam into EHR Vault
                </nord-button>
              </div>
            </div>
          </nord-card>
        ` : ""}

        <!-- Scheduled Telehealth Conferences -->
        <nord-card padding="m">
          <div class="row between" style="margin-bottom:12px">
            <span class="badge-ai">${icon("video")} Telehealth Examination Schedule</span>
            <nord-badge variant="neutral">${s.videoState.sessions.length} Appointments</nord-badge>
          </div>

          <div style="display:flex;flex-direction:column;gap:10px">
            ${s.videoState.sessions.map((sess) => `
              <div style="padding:12px;border:1px solid var(--n-color-border,#d5d9de);border-radius:8px;background:var(--n-color-surface,#fff);display:flex;justify-content:space-between;align-items:center">
                <div>
                  <div class="row" style="gap:8px">
                    <strong style="font-size:.85rem">${sess.title}</strong>
                    <nord-badge variant="${sess.status === "Ready to Join" ? "success" : "neutral"}">${sess.status}</nord-badge>
                  </div>
                  <div class="muted" style="font-size:.75rem;margin:3px 0">
                    <strong>Client:</strong> ${sess.client} · <strong>Participants:</strong> ${sess.participants}
                  </div>
                  <div class="tnum" style="font-size:.72rem;color:var(--rachel-ai)">
                    Scheduled: ${sess.scheduledFor} · DHS 105.17 Compliant
                  </div>
                </div>

                <div class="row" style="gap:8px">
                  <nord-button variant="primary" size="s" data-start-video="${sess.id}">
                    ${icon("video")}&nbsp;Join Video Room
                  </nord-button>
                </div>
              </div>
            `).join("")}
          </div>
        </nord-card>
      </div>
    `;

    // Start video room
    container.querySelectorAll("[data-start-video]").forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute("data-start-video");
        const sess = s.videoState.sessions.find((x) => x.id === id);
        if (sess) {
          s.videoState.activeRoom = sess;
          updateOSState((draft) => {
            draft.videoState = s.videoState;
          });
          this.render(container, ctx);
        }
      };
    });

    // Leave video room
    const leaveBtn = container.querySelector("#btn-leave-video");
    if (leaveBtn) {
      leaveBtn.onclick = () => {
        s.videoState.activeRoom = null;
        updateOSState((draft) => {
          draft.videoState = s.videoState;
        });
        this.render(container, ctx);
      };
    }

    // Capture photo
    const snapBtn = container.querySelector("#btn-snap-photo");
    if (snapBtn) {
      snapBtn.onclick = () => {
        alert("Clinical Telehealth Snapshot captured! Auto-stamped with SHA-256 seal and attached to Arthur's EHR examination file.");
      };
    }

    // Seal into EHR
    const sealBtn = container.querySelector("#btn-save-telehealth-ehr");
    if (sealBtn) {
      sealBtn.onclick = () => {
        alert("Telehealth 60-Day RN Supervisory Visit successfully sealed and saved into Client EHR Vault!");
        s.videoState.activeRoom = null;
        updateOSState((draft) => {
          draft.videoState = s.videoState;
        });
        this.render(container, ctx);
      };
    }
  },
};
