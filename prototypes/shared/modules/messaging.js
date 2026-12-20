// Module: Messaging & 2-Way SMS Dispatch
// Dedicated module for direct client/family portal chat, PCW field dispatch, and emergency broadcasts.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";
import { apiClient, showToast } from "../api-client.js";

let _msgHydrated = false;
let _msgSource = "local";

const DEFAULT_THREADS = [
  {
    id: "thread-arthur",
    title: "Arthur & Sophia Kowalski (Client / Family)",
    type: "Client Chat + SMS",
    phone: "+1-414-555-0192",
    badge: "Active",
    messages: [
      { sender: "Sophia Kowalski", text: "Hi Rachel, Arthur is feeling much better today after physical therapy. Can we confirm Dana's arrival time tomorrow?", time: "08:15 AM", isStaff: false },
      { sender: "Rachel Green, RN (Lakeshore)", text: "Good morning Sophia! Yes, Dana Whitfield is scheduled from 10:00 AM to 2:00 PM for Arthur's morning care and meal prep. Her EVV GPS check-in will notify you automatically when she arrives.", time: "08:20 AM", isStaff: true },
      { sender: "Arthur Kowalski", text: "Thank you Rachel, see Dana tomorrow!", time: "08:22 AM", isStaff: false },
    ],
  },
  {
    id: "thread-dana",
    title: "Dana Whitfield, PCW (Assigned Staff)",
    type: "PCW Field Dispatch",
    phone: "+1-414-555-0148",
    badge: "On Shift",
    messages: [
      { sender: "Rachel Green, RN (Lakeshore)", text: "Dana, please review Arthur's updated Care Plan. We added a 15-minute passive range of motion exercise before lunch.", time: "Yesterday 09:00 AM", isStaff: true },
      { sender: "Dana Whitfield, PCW", text: "Got it! Reviewed in the Nurse Rachel app. Will complete the ADL checklist and log transfer variance notes.", time: "Yesterday 09:12 AM", isStaff: false },
    ],
  },
  {
    id: "thread-broadcast",
    title: "All PCW Caregiver Broadcast Channel",
    type: "Agency Broadcast",
    phone: "All Field Staff (18 Workers)",
    badge: "18 PCWs",
    messages: [
      { sender: "Lakeshore Agency Dispatch", text: "Reminder to all PCWs: Milwaukee winter weather advisory active. Please allow 15 extra minutes for transit and verify EVV check-in upon arrival at client homes.", time: "Nov 6, 2026 07:00 AM", isStaff: true },
    ],
  },
];

export default {
  id: "messaging",
  tabId: "messaging",
  label: "Messaging & SMS",
  shortLabel: "Direct Care Chat · 2-Way Client, PCW & Care Team SMS",
  icon: "chat",
  badge: "2-Way",
  category: "Communications",
  render(container, ctx = {}) {
    const s = getOSState();
    if (!s.messagingState) {
      s.messagingState = {
        threads: [...DEFAULT_THREADS],
        activeThreadId: "thread-arthur",
      };
    }

    // Hydrate persisted SMS/internal messages from MongoDB Atlas once per session
    if (!_msgHydrated) {
      _msgHydrated = true;
      apiClient.comms.listLogs("sms").then((logs) => {
        if (Array.isArray(logs) && logs.length) {
          _msgSource = "MongoDB Atlas";
          updateOSState((draft) => {
            if (!draft.messagingState) {
              draft.messagingState = { threads: [...DEFAULT_THREADS], activeThreadId: "thread-arthur" };
            }
            const t = draft.messagingState.threads[0];
            if (t) {
              const seen = new Set(t.messages.map((m) => m.text));
              logs.slice(0, 10).reverse().forEach((row) => {
                if (row.body && !seen.has(row.body)) {
                  t.messages.push({
                    sender: row.sender || "Nurse Rachel Care Platform",
                    text: row.body,
                    time: row.created_at ? new Date(row.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Synced",
                    isStaff: row.direction !== "INBOUND",
                  });
                }
              });
            }
          });
          if (container.isConnected) this.render(container, ctx);
        }
      }).catch(() => {});
    }

    const activeThread = s.messagingState.threads.find((t) => t.id === s.messagingState.activeThreadId) || s.messagingState.threads[0];

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <!-- Top Status Card -->
        <nord-card padding="m">
          <div class="row between" style="flex-wrap:wrap;gap:10px">
            <div>
              <span class="badge-ai">${icon("chat")} Real-time Two-Way Care Team Messaging</span>
              <h2 style="margin:4px 0 2px;font-size:1.2rem">
                Twilio 10DLC A2P Carrier Verified · Client, Family &amp; PCW Field Dispatch
              </h2>
              <p class="muted" style="margin:0;font-size:.78rem">
                Direct SMS and in-app instant chat synchronization across the Client Care Portal, PCW Companion App, and Agency Desktop OS.
              </p>
            </div>
            <div class="row" style="gap:8px">
              <nord-badge variant="success">10DLC Carrier Verified</nord-badge>
              <nord-badge variant="${_msgSource === "MongoDB Atlas" ? "success" : "neutral"}">${_msgSource}</nord-badge>
            </div>
          </div>
        </nord-card>

        <div class="grid cols-2" style="display:grid;grid-template-columns:360px minmax(0,1fr);gap:14px">
          <!-- Left: Channels / Threads List -->
          <nord-card padding="m">
            <div class="row between" style="margin-bottom:10px">
              <span class="badge-ai">${icon("chat")} Conversations</span>
              <nord-badge variant="neutral">${s.messagingState.threads.length} Channels</nord-badge>
            </div>

            <div style="display:flex;flex-direction:column;gap:8px">
              ${s.messagingState.threads.map((t) => `
                <div class="nr-thread-item" data-thread-id="${t.id}" style="padding:10px;border:1px solid ${t.id === activeThread.id ? "var(--n-color-accent,#6366f1)" : "var(--n-color-border,#d5d9de)"};border-radius:8px;background:${t.id === activeThread.id ? "var(--rachel-ai-bg,#eef2ff)" : "var(--n-color-surface,#fff)"};cursor:pointer">
                  <div class="row between">
                    <strong style="font-size:.78rem">${t.title}</strong>
                    <nord-badge variant="${t.id === activeThread.id ? "highlight" : "neutral"}">${t.badge}</nord-badge>
                  </div>
                  <div class="muted" style="font-size:.7rem;margin:3px 0">${t.type} · ${t.phone}</div>
                  <div style="font-size:.72rem;color:var(--n-color-text,#11181c);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
                    ${t.messages[t.messages.length - 1]?.text || "No messages"}
                  </div>
                </div>
              `).join("")}
            </div>
          </nord-card>

          <!-- Right: Active Chat Viewport -->
          <nord-card padding="m" style="display:flex;flex-direction:column;justify-content:space-between;min-height:500px">
            <!-- Channel Header -->
            <div class="row between" style="border-bottom:1px solid var(--n-color-border,#d5d9de);padding-bottom:10px;margin-bottom:12px">
              <div>
                <h3 style="margin:0;font-size:1.02rem">${activeThread.title}</h3>
                <div class="muted" style="font-size:.74rem">${activeThread.type} · Direct Line: ${activeThread.phone}</div>
              </div>
              <nord-badge variant="success">Online · Encrypted</nord-badge>
            </div>

            <!-- Messages Stream -->
            <div id="nr-chat-stream" style="flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:10px;padding:8px 4px;max-height:360px">
              ${activeThread.messages.map((m) => `
                <div style="display:flex;flex-direction:column;align-items:${m.isStaff ? "flex-end" : "flex-start"}">
                  <div style="font-size:.68rem;color:var(--n-color-text-weaker,#6b7785);margin-bottom:2px">
                    ${m.sender} · <span class="tnum">${m.time}</span>
                  </div>
                  <div style="max-width:80%;padding:9px 13px;border-radius:${m.isStaff ? "12px 12px 2px 12px" : "12px 12px 12px 2px"};background:${m.isStaff ? "var(--n-color-accent,#6366f1)" : "var(--n-color-background,#f4f5f7)"};color:${m.isStaff ? "#fff" : "var(--n-color-text,#11181c)"};font-size:.78rem;line-height:1.45;box-shadow:0 1px 2px rgba(0,0,0,0.05)">
                    ${m.text}
                  </div>
                </div>
              `).join("")}
            </div>

            <!-- Compose & Quick Templates -->
            <div style="border-top:1px solid var(--n-color-border,#d5d9de);padding-top:10px;margin-top:10px">
              <!-- Quick Clinical Templates -->
              <div class="row" style="gap:6px;margin-bottom:8px;flex-wrap:wrap">
                <span class="muted" style="font-size:.7rem">Quick Templates:</span>
                <button type="button" class="nr-quick-tpl" data-tpl="PA APPROVED: ForwardHealth approved your 40 hrs/wk authorization. Your schedule is active in the app." style="font-size:.68rem;padding:2px 8px;border-radius:999px;border:1px solid var(--n-color-border,#d5d9de);background:#fff;cursor:pointer">PA Approved</button>
                <button type="button" class="nr-quick-tpl" data-tpl="REMINDER: 60-Day RN Supervisory Visit scheduled for today at 2:00 PM." style="font-size:.68rem;padding:2px 8px;border-radius:999px;border:1px solid var(--n-color-border,#d5d9de);background:#fff;cursor:pointer">60-Day Visit</button>
                <button type="button" class="nr-quick-tpl" data-tpl="EVV GPS CONFIRMED: PCW clocked in at residence. Care shift underway." style="font-size:.68rem;padding:2px 8px;border-radius:999px;border:1px solid var(--n-color-border,#d5d9de);background:#fff;cursor:pointer">EVV Confirmed</button>
              </div>

              <form id="nr-chat-form" style="display:flex;gap:8px">
                <input id="chat-input" class="nr-input" placeholder="Type a message or SMS dispatch..." style="flex:1;font-size:.78rem" required />
                <nord-button type="submit" variant="primary" size="s">
                  ${icon("send")}&nbsp;Send SMS
                </nord-button>
              </form>
            </div>
          </nord-card>
        </div>
      </div>
    `;

    // Thread switch
    container.querySelectorAll("[data-thread-id]").forEach((el) => {
      el.onclick = () => {
        const id = el.getAttribute("data-thread-id");
        s.messagingState.activeThreadId = id;
        updateOSState((draft) => {
          draft.messagingState = s.messagingState;
        });
        apiClient.comms.sendMessage({
          recipient_phone: activeThread.phone,
          recipient_name: activeThread.title,
          client_id: activeThread.id === "thread-arthur" ? "c-arthur" : "c-ellie",
          message_text: val,
          channel: "sms",
        }).then((res) => {
          if (res?.source === "mongodb") _msgSource = "MongoDB Atlas";
        }).catch(() => showToast("Message stored locally (API offline).", "warning"));
        this.render(container, ctx);
      };
    });

    // Quick templates
    container.querySelectorAll(".nr-quick-tpl").forEach((btn) => {
      btn.onclick = () => {
        const tpl = btn.getAttribute("data-tpl");
        const inp = container.querySelector("#chat-input");
        if (inp) inp.value = tpl;
      };
    });

    // Chat submit
    const chatForm = container.querySelector("#nr-chat-form");
    if (chatForm) {
      chatForm.onsubmit = (e) => {
        e.preventDefault();
        const inp = container.querySelector("#chat-input");
        const val = inp ? inp.value.trim() : "";
        if (!val) return;

        activeThread.messages.push({
          sender: "Rachel Green, RN (Lakeshore)",
          text: val,
          time: "Just now",
          isStaff: true,
        });

        updateOSState((draft) => {
          draft.messagingState = s.messagingState;
        });
        apiClient.comms.sendMessage({
          recipient_phone: activeThread.phone,
          recipient_name: activeThread.title,
          client_id: activeThread.id === "thread-arthur" ? "c-arthur" : "c-ellie",
          message_text: val,
          channel: "sms",
        }).then((res) => {
          if (res?.source === "mongodb") _msgSource = "MongoDB Atlas";
        }).catch(() => showToast("Message stored locally (API offline).", "warning"));
        this.render(container, ctx);

        // Scroll chat stream
        setTimeout(() => {
          const stream = container.querySelector("#nr-chat-stream");
          if (stream) stream.scrollTop = stream.scrollHeight;
        }, 50);
      };
    }
  },
};
