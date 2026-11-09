// Module: Nurse Rachel AI
// Dedicated full-page chat interface for Nurse Rachel, backed by the real
// local Hermes agent (POST /api/nurse-rachel/chat), restricted to no tool
// access -- see clinical_core/integrations/hermes_agent.py for the safety
// boundary this depends on. Shares the same backend endpoint as the global
// floating avatar (nurse-rachel-avatar.js); this module is the
// full-screen, conversation-history version.

import { icon } from "../icons.js";
import { showToast } from "../api-client.js";

export default {
  id: "nurse-rachel-ai",
  tabId: "nurse-rachel-ai",
  label: "Nurse Rachel AI",
  shortLabel: "Chat with Nurse Rachel, powered by the local Hermes agent",
  icon: "spark",
  badge: "AI",
  category: "Clinical & Care",

  render(container, ctx = {}) {
    const self = this;
    const ns = (self._state ||= { messages: [], sending: false, backendStatus: null });

    const checkStatus = async () => {
      try {
        ns.backendStatus = await (await fetch("/api/nurse-rachel/status")).json();
      } catch {
        ns.backendStatus = { status: "ERROR" };
      }
      paint();
    };

    const send = async (text) => {
      if (!text.trim() || ns.sending) return;
      ns.messages.push({ role: "user", text });
      ns.sending = true;
      paint();

      try {
        const res = await fetch("/api/nurse-rachel/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text, module_context: "User is on the Nurse Rachel AI full chat page (no specific module open)." }),
        });
        const data = await res.json();
        if (data.status === "OK") {
          ns.messages.push({ role: "assistant", text: data.reply });
        } else {
          ns.messages.push({ role: "system", text: `[${data.status}] ${data.detail || "No response."}` });
        }
      } catch (err) {
        ns.messages.push({ role: "system", text: `[ERROR] ${err.message}` });
      }
      ns.sending = false;
      paint();
    };

    const paint = () => {
      container.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:14px;width:100%;max-width:820px;margin:0 auto;height:calc(100vh - 140px)">
          <nord-card padding="m" style="border:1px solid #cbd5e1;border-top:4px solid #5e81ac">
            <div class="row" style="gap:10px;align-items:center">
              <span style="font-size:1.6rem">🩺</span>
              <div>
                <h2 style="margin:0;font-size:1.1rem">Nurse Rachel AI</h2>
                <span class="muted" style="font-size:.76rem">
                  ${ns.backendStatus?.status === "CONFIGURED" ? "Connected to local Hermes agent (no tool access)" :
                    ns.backendStatus ? "Hermes agent not available on this server" : "Checking connection…"}
                </span>
              </div>
            </div>
          </nord-card>

          <div style="flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:10px;padding:4px">
            ${ns.messages.length === 0 ? `<p class="muted" style="text-align:center;margin-top:40px;font-size:.85rem">Ask Nurse Rachel about a client, a claim, EVV compliance, or anything else in the agency.</p>` : ""}
            ${ns.messages.map((m) => `
              <div style="align-self:${m.role === "user" ? "flex-end" : "flex-start"};max-width:75%">
                <div style="background:${m.role === "user" ? "#5e81ac" : m.role === "system" ? "#fef2f2" : "#f1f5f9"};color:${m.role === "user" ? "#fff" : m.role === "system" ? "#991b1b" : "#0f172a"};padding:10px 14px;border-radius:12px;font-size:.88rem;white-space:pre-wrap">${m.text}</div>
              </div>
            `).join("")}
            ${ns.sending ? `<div class="muted" style="font-size:.8rem">Nurse Rachel is thinking…</div>` : ""}
          </div>

          <form id="nr-chat-form" style="display:flex;gap:8px">
            <input id="nr-chat-input" placeholder="Ask Nurse Rachel…" style="flex:1;padding:10px 14px;border:1px solid #cbd5e1;border-radius:8px;font-size:.88rem" ${ns.sending ? "disabled" : ""} />
            <button type="submit" style="padding:10px 18px;background:#5e81ac;color:#fff;border:none;border-radius:8px;font-weight:600;cursor:pointer" ${ns.sending ? "disabled" : ""}>Send</button>
          </form>
        </div>
      `;
      const form = container.querySelector("#nr-chat-form");
      const input = container.querySelector("#nr-chat-input");
      if (form) {
        form.onsubmit = (e) => {
          e.preventDefault();
          const text = input.value;
          input.value = "";
          send(text);
        };
      }
      const scrollArea = container.querySelector("div[style*='overflow-y:auto']");
      if (scrollArea) scrollArea.scrollTop = scrollArea.scrollHeight;
    };

    paint();
    checkStatus();
  },
};
