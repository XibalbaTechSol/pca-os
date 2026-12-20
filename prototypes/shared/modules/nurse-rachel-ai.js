// Module: Nurse Rachel AI
// Dedicated full-page clinical AI workspace wired to MongoDB Atlas persistent
// agent context (`pca_os_clinical.agents`, `agent_sessions`, `agent_messages`,
// `agent_memories`) and the live Nurse Rachel Agent Engine stack (:3002).
import { apiClient, getActiveClientScope, resolveAgentScope, showToast } from "../api-client.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getSessionKey(agentId) {
  return `nurse_rachel_agent_session_${agentId}`;
}

function getSessionId(agentId) {
  const key = getSessionKey(agentId);
  let id = sessionStorage.getItem(key);
  if (!id) {
    const rand = (crypto && crypto.randomUUID)
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    id = `pca-os-${agentId}-${rand.slice(0, 12)}`;
    sessionStorage.setItem(key, id);
  }
  return id;
}

function resetSessionId(agentId) {
  const rand = (crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const id = `pca-os-${agentId}-${rand.slice(0, 12)}`;
  sessionStorage.setItem(getSessionKey(agentId), id);
  return id;
}

function getUserId(agentId) {
  const key = `nurse_rachel_agent_user_${agentId}`;
  let id = localStorage.getItem(key);
  if (!id) {
    const rand = (crypto && crypto.randomUUID)
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    id = `user-${rand.slice(0, 12)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

const SCOPE_LABELS = {
  ALL: "Agency Roster (All Clients)",
  WI_LTC_9901: "Eleanor Jenkins (WI_LTC_9901)",
  "c-ellie": "Eleanor Jenkins (c-ellie)",
  WI_LTC_9902: "Arthur Kowalski (WI_LTC_9902)",
  "c-arthur": "Arthur Kowalski (c-arthur)",
  WI_LTC_9903: "Dorothy Zimmerman (WI_LTC_9903)",
  "c-maria": "Maria Delgado (c-maria)",
};

export default {
  id: "nurse-rachel-ai",
  tabId: "nurse-rachel-ai",
  label: "Nurse Rachel AI",
  shortLabel: "Live clinical agent with persistent MongoDB context",
  icon: "spark",
  badge: "AI",
  category: "Clinical Care",

  render(container) {
    const self = this;
    const ns = (self._state ||= {
      agentId: localStorage.getItem("nr_selected_agent_id") || "nurse-rachel-clinical",
      agents: [],
      memories: [],
      messages: [],
      sending: false,
      backendStatus: null,
      clientScope: getActiveClientScope(),
      showAddMemory: false,
      hydratedSession: null,
    });
    ns.clientScope = getActiveClientScope();

    const loadAgentsAndContext = async () => {
      const scope = resolveAgentScope(ns.clientScope);
      const sid = getSessionId(ns.agentId);
      const rep = () => {
        if (typeof ns.paint === "function") ns.paint();
      };

      const statusTask = fetch("/api/nurse-rachel/status", { signal: AbortSignal.timeout(8000) })
        .then(async (res) => {
          if (res.ok) ns.backendStatus = await res.json();
        })
        .catch(() => {
          ns.backendStatus = { status: "ERROR", mongodb: { connected: false } };
        })
        .finally(rep);

      const agentsTask = apiClient.agents.list().then((agentsRes) => {
        if (agentsRes && Array.isArray(agentsRes.agents)) {
          ns.agents = agentsRes.agents;
        }
        rep();
      }).catch(() => {});

      const ctxTask = apiClient.agents.listContext(ns.agentId, scope).then((ctxRes) => {
        if (ctxRes && Array.isArray(ctxRes.memories)) {
          ns.memories = ctxRes.memories;
        }
        rep();
      }).catch(() => {});

      let sessTask = Promise.resolve();
      if (ns.hydratedSession !== `${ns.agentId}:${sid}`) {
        ns.hydratedSession = `${ns.agentId}:${sid}`;
        sessTask = apiClient.agents.getSession(ns.agentId, sid).then((sessRes) => {
          if (sessRes && Array.isArray(sessRes.messages) && sessRes.messages.length > 0) {
            ns.messages = sessRes.messages.map((m) => ({
              role: m.role === "assistant" ? "assistant" : m.role === "user" ? "user" : "system",
              text: m.text || "",
            }));
          }
          rep();
        }).catch(() => {});
      }

      await Promise.all([statusTask, agentsTask, ctxTask, sessTask]);
    };

    if (!self._scopeListenerBound) {
      self._scopeListenerBound = true;
      window.addEventListener("nr:client-scope-change", (evt) => {
        ns.clientScope = (evt && evt.detail) ? String(evt.detail) : getActiveClientScope();
        void loadAgentsAndContext();
      });
    }

    const send = async (text) => {
      const trimmed = String(text || "").trim();
      if (!trimmed || ns.sending) return;
      ns.messages.push({ role: "user", text: trimmed });
      ns.sending = true;
      paint();

      const scope = resolveAgentScope(ns.clientScope);
      const sid = getSessionId(ns.agentId);
      try {
        const res = await fetch("/api/nurse-rachel/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: trimmed,
            module_context: `surface=agency_desktop, module=Nurse Rachel AI, client_scope=${scope}`,
            session_id: sid,
            user_id: getUserId(ns.agentId),
            agent_id: ns.agentId,
            client_scope: scope,
          }),
        });
        const data = await res.json();
        if (res.ok && data.status === "OK" && data.reply) {
          ns.messages.push({
            role: "assistant",
            text: data.reply,
            meta: data.mongodb_persisted
              ? `Saved to MongoDB Atlas · ${data.memories_applied || 0} context note(s) applied`
              : "",
          });
        } else {
          ns.messages.push({
            role: "system",
            text: `[${data.status || res.status}] ${data.detail || "No response from agent."}`,
          });
        }
      } catch (err) {
        ns.messages.push({ role: "system", text: `[ERROR] ${err.message}` });
      }
      ns.sending = false;
      paint();
    };

    const paint = () => {
      const aeOnline = ns.backendStatus?.agent_engine?.online || ns.backendStatus?.backend === "agent_engine";
      const mongoConnected = Boolean(ns.backendStatus?.mongodb?.connected);
      const activeScope = ns.clientScope || getActiveClientScope();
      const activeScopeLabel = SCOPE_LABELS[activeScope] || activeScope;
      const agentOptions = ns.agents.length > 0
        ? ns.agents
        : [
            { id: "nurse-rachel-clinical", name: "Nurse Rachel — Clinical Operations", access_boundary: "STAFF_ACTIVE_CLIENT" },
            { id: "nurse-rachel-compliance", name: "Nurse Rachel — Compliance & EVV Auditor", access_boundary: "AGENCY_COMPLIANCE" },
            { id: "nurse-rachel-client-portal", name: "Nurse Rachel — Client Care Companion", access_boundary: "CLIENT_SELF_ONLY" },
          ];
      const activeAgent = agentOptions.find((a) => a.id === ns.agentId) || agentOptions[0];

      container.innerHTML = `
        <div style="display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:14px;width:100%;height:calc(100vh - 124px);min-height:580px">
          <!-- Primary Chat Column -->
          <div style="display:flex;flex-direction:column;gap:12px;min-width:0;height:100%">
            <div style="background:#FFFFFF;border:1px solid #EAECF0;border-radius:12px;padding:12px 16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px">
              <div style="display:flex;align-items:center;gap:10px;min-width:0">
                <div style="width:34px;height:34px;border-radius:8px;background:#EFF8FF;border:1px solid #D1E9FF;color:#1570EF;display:grid;place-items:center;font-weight:700;font-size:0.78rem;flex-shrink:0">NR</div>
                <div style="min-width:0">
                  <select id="nr-agent-selector" aria-label="Active MongoDB Agent" style="height:28px;border:1px solid #D0D5DD;border-radius:6px;padding:0 8px;font-size:0.84rem;font-weight:600;color:#101828;background:#FFFFFF;cursor:pointer;max-width:300px">
                    ${agentOptions.map((a) => `<option value="${escapeHtml(a.id)}" ${a.id === ns.agentId ? "selected" : ""}>${escapeHtml(a.name)}</option>`).join("")}
                  </select>
                  <div style="font-size:0.71rem;color:#667085;margin-top:2px">
                    Boundary: <strong style="color:#344054">${escapeHtml(activeAgent.access_boundary || "STAFF_ACTIVE_CLIENT")}</strong> · Scope: <strong style="color:#175CD3">${escapeHtml(activeScopeLabel)}</strong>
                  </div>
                </div>
              </div>
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px">
                <span style="padding:3px 9px;border-radius:999px;font-size:0.69rem;font-weight:600;border:1px solid ${mongoConnected ? "#B2DDFF" : "#FEDF89"};background:${mongoConnected ? "#EFF8FF" : "#FFFAEB"};color:${mongoConnected ? "#175CD3" : "#B54708"}">
                  ${mongoConnected ? "MongoDB Atlas · pca_os_clinical" : "Atlas Reconnecting"}
                </span>
                <span style="padding:3px 9px;border-radius:999px;font-size:0.69rem;font-weight:600;border:1px solid ${aeOnline ? "#A6F4C5" : "#FEDF89"};background:${aeOnline ? "#ECFDF3" : "#FFFAEB"};color:${aeOnline ? "#027A48" : "#B54708"}">
                  ${aeOnline ? "Agent Online" : "Offline"}
                </span>
                <button type="button" id="nr-new-session-btn" style="height:28px;padding:0 10px;border-radius:7px;border:1px solid #D0D5DD;background:#FFFFFF;color:#344054;font-size:0.72rem;font-weight:500;cursor:pointer">
                  New Session
                </button>
              </div>
            </div>

            <div style="display:flex;flex-wrap:wrap;gap:6px">
              <button type="button" class="nr-ai-chip" data-prompt="Audit 60-day RN supervisory visit clocks across the active scope and flag any overdue DHS 105.17 visits." style="padding:5px 10px;border:1px solid #D0D5DD;background:#FFFFFF;border-radius:8px;font-size:0.73rem;font-weight:500;color:#344054;cursor:pointer">Audit 60-Day RN Clocks</button>
              <button type="button" class="nr-ai-chip" data-prompt="Review pending CMS-485 physician orders and summarize any billing holds or signatures needed." style="padding:5px 10px;border:1px solid #D0D5DD;background:#FFFFFF;border-radius:8px;font-size:0.73rem;font-weight:500;color:#344054;cursor:pointer">Review Pending CMS-485</button>
              <button type="button" class="nr-ai-chip" data-prompt="Summarize the active client care plan, pinned context memories, and latest supervisory status." style="padding:5px 10px;border:1px solid #D0D5DD;background:#FFFFFF;border-radius:8px;font-size:0.73rem;font-weight:500;color:#344054;cursor:pointer">Check Active Care Plan</button>
              <button type="button" class="nr-ai-chip" data-prompt="Verify Sandata Alt-EVV v3.4 compliance requirements under 21st Century Cures Act Section 12006(a)." style="padding:5px 10px;border:1px solid #D0D5DD;background:#FFFFFF;border-radius:8px;font-size:0.73rem;font-weight:500;color:#344054;cursor:pointer">Verify Sandata EVV Rules</button>
            </div>

            <div id="nr-chat-scroll" style="flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:10px;padding:14px;background:#FFFFFF;border:1px solid #EAECF0;border-radius:12px">
              ${ns.messages.length === 0 ? `<p style="color:#667085;text-align:center;margin:auto;max-width:460px;font-size:0.84rem;line-height:1.5">Connected to persistent MongoDB agent <strong>${escapeHtml(activeAgent.name)}</strong>. Every turn and pinned clinical note is stored in Atlas <code>pca_os_clinical</code> and recalled automatically.</p>` : ""}
              ${ns.messages.map((m) => `
                <div style="align-self:${m.role === "user" ? "flex-end" : "flex-start"};max-width:80%">
                  <div style="background:${m.role === "user" ? "#1570EF" : m.role === "system" ? "#FEF3F2" : "#F9FAFB"};color:${m.role === "user" ? "#FFFFFF" : m.role === "system" ? "#B42318" : "#101828"};border:1px solid ${m.role === "user" ? "#1570EF" : m.role === "system" ? "#FECDCA" : "#EAECF0"};padding:10px 14px;border-radius:12px;font-size:0.84rem;line-height:1.5;white-space:pre-wrap">${escapeHtml(m.text)}</div>
                  ${m.meta ? `<div style="font-size:0.66rem;color:#667085;margin-top:3px;padding-left:4px">${escapeHtml(m.meta)}</div>` : ""}
                </div>
              `).join("")}
              ${ns.sending ? `<div style="color:#667085;font-size:0.8rem;padding:4px 6px">Nurse Rachel is reviewing your request with MongoDB context…</div>` : ""}
            </div>

            <form id="nr-chat-form" style="display:flex;gap:8px">
              <input id="nr-chat-input" placeholder="Ask Nurse Rachel (audits, EVV, CMS-485, roster, rules)…" style="flex:1;height:40px;padding:0 14px;border:1px solid #D0D5DD;border-radius:8px;font-size:0.85rem;background:#FFFFFF;color:#101828" ${ns.sending ? "disabled" : ""} />
              <button type="submit" style="height:40px;padding:0 18px;background:#1570EF;color:#FFFFFF;border:none;border-radius:8px;font-weight:600;font-size:0.84rem;cursor:pointer" ${ns.sending ? "disabled" : ""}>${ns.sending ? "Thinking…" : "Send"}</button>
            </form>
          </div>

          <!-- Right: Persistent MongoDB Agent Context Panel -->
          <aside style="display:flex;flex-direction:column;gap:10px;background:#FFFFFF;border:1px solid #EAECF0;border-radius:12px;padding:14px;height:100%;overflow:hidden">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;border-bottom:1px solid #EAECF0;padding-bottom:10px">
              <div>
                <div style="font-size:0.82rem;font-weight:600;color:#101828">Persistent Context</div>
                <div style="font-size:0.69rem;color:#667085">${ns.memories.length} pinned note(s) in Atlas</div>
              </div>
              <button type="button" id="nr-toggle-add-mem" style="height:28px;padding:0 10px;border-radius:7px;border:1px solid #B2DDFF;background:#EFF8FF;color:#175CD3;font-size:0.72rem;font-weight:600;cursor:pointer">
                ${ns.showAddMemory ? "Cancel" : "+ Pin Context"}
              </button>
            </div>

            ${ns.showAddMemory ? `
              <form id="nr-add-mem-form" style="display:flex;flex-direction:column;gap:7px;padding:10px;background:#F9FAFB;border:1px solid #EAECF0;border-radius:8px">
                <input name="title" placeholder="Title (e.g. Oxygen tubing check)" required style="height:32px;padding:0 8px;border:1px solid #D0D5DD;border-radius:6px;font-size:0.75rem;background:#FFFFFF;color:#101828" />
                <select name="category" style="height:30px;padding:0 6px;border:1px solid #D0D5DD;border-radius:6px;font-size:0.73rem;background:#FFFFFF;color:#344054">
                  <option value="clinical_note">Clinical Note</option>
                  <option value="policy">Policy / Rule</option>
                  <option value="supervisory_watch">Supervisory Watch</option>
                  <option value="safety_reminder">Safety Reminder</option>
                </select>
                <textarea name="content" rows="3" placeholder="Persistent instruction or clinical context remembered across sessions…" required style="padding:7px 8px;border:1px solid #D0D5DD;border-radius:6px;font-size:0.75rem;background:#FFFFFF;color:#101828;resize:vertical"></textarea>
                <button type="submit" style="height:32px;border:none;border-radius:6px;background:#1570EF;color:#FFFFFF;font-size:0.75rem;font-weight:600;cursor:pointer">Save to MongoDB Atlas</button>
              </form>
            ` : ""}

            <div style="flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:8px">
              ${ns.memories.length === 0 ? `<div style="font-size:0.75rem;color:#667085;padding:12px 4px">No pinned memories for this agent and scope yet.</div>` : ns.memories.map((m) => `
                <div style="padding:10px;border:1px solid #EAECF0;border-radius:8px;background:#F9FAFB;display:flex;flex-direction:column;gap:4px">
                  <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:6px">
                    <strong style="font-size:0.76rem;color:#101828;line-height:1.3">${escapeHtml(m.title)}</strong>
                    <button type="button" class="nr-del-mem" data-mem-id="${escapeHtml(m.id)}" title="Remove memory" style="border:none;background:none;color:#98A2B3;cursor:pointer;font-size:0.9rem;line-height:1;padding:0">&times;</button>
                  </div>
                  <div style="font-size:0.72rem;color:#475467;line-height:1.4">${escapeHtml(m.content)}</div>
                  <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:2px">
                    <span style="font-size:0.63rem;padding:1px 6px;border-radius:99px;background:#EFF8FF;color:#175CD3;border:1px solid #D1E9FF">${escapeHtml(m.client_scope)}</span>
                    <span style="font-size:0.63rem;padding:1px 6px;border-radius:99px;background:#F2F4F7;color:#475467;border:1px solid #EAECF0">${escapeHtml(m.category)}</span>
                  </div>
                </div>
              `).join("")}
            </div>

            <div style="border-top:1px solid #EAECF0;padding-top:8px;font-size:0.67rem;color:#667085;display:flex;flex-direction:column;gap:2px">
              <div>Atlas Cluster: <strong style="color:#344054">${escapeHtml(ns.backendStatus?.mongodb?.cluster || "ShieldCloudCluster0")}</strong></div>
              <div>Engine Memory Docs: <strong style="color:#344054">${escapeHtml(ns.backendStatus?.mongodb?.agent_engine_memory_docs ?? "—")}</strong> · Sessions: <strong style="color:#344054">${escapeHtml(ns.backendStatus?.mongodb?.agent_engine_sessions ?? "—")}</strong></div>
            </div>
          </aside>
        </div>
      `;

      const agentSel = container.querySelector("#nr-agent-selector");
      if (agentSel) {
        agentSel.onchange = () => {
          ns.agentId = agentSel.value;
          localStorage.setItem("nr_selected_agent_id", ns.agentId);
          ns.messages = [];
          ns.hydratedSession = null;
          void loadAgentsAndContext();
        };
      }

      const newSessionBtn = container.querySelector("#nr-new-session-btn");
      if (newSessionBtn) {
        newSessionBtn.onclick = () => {
          resetSessionId(ns.agentId);
          ns.messages = [];
          ns.hydratedSession = null;
          showToast("Started fresh persistent agent session.", "info");
          paint();
        };
      }

      const toggleAddBtn = container.querySelector("#nr-toggle-add-mem");
      if (toggleAddBtn) {
        toggleAddBtn.onclick = () => {
          ns.showAddMemory = !ns.showAddMemory;
          paint();
        };
      }

      const addForm = container.querySelector("#nr-add-mem-form");
      if (addForm) {
        addForm.onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(addForm);
          const scope = activeAgent.access_boundary === "CLIENT_SELF_ONLY" && activeScope === "ALL"
            ? "WI_LTC_9901"
            : resolveAgentScope(activeScope);
          const saved = await apiClient.agents.saveContext(ns.agentId, {
            title: String(fd.get("title") || ""),
            category: String(fd.get("category") || "clinical_note"),
            content: String(fd.get("content") || ""),
            client_scope: scope,
            importance: "high",
            created_by: "rn_supervisor",
          });
          if (saved) {
            ns.showAddMemory = false;
            await loadAgentsAndContext();
          }
        };
      }

      container.querySelectorAll(".nr-del-mem").forEach((btn) => {
        btn.onclick = async () => {
          const memId = btn.getAttribute("data-mem-id");
          if (!memId) return;
          const res = await apiClient.agents.deleteContext(ns.agentId, memId);
          if (res) await loadAgentsAndContext();
        };
      });

      container.querySelectorAll(".nr-ai-chip").forEach((chip) => {
        chip.onclick = () => {
          const prompt = chip.getAttribute("data-prompt") || "";
          if (prompt) void send(prompt);
        };
      });

      const form = container.querySelector("#nr-chat-form");
      const input = container.querySelector("#nr-chat-input");
      if (form) {
        form.onsubmit = (e) => {
          e.preventDefault();
          const text = input.value;
          input.value = "";
          void send(text);
        };
      }
      const scrollArea = container.querySelector("#nr-chat-scroll");
      if (scrollArea) scrollArea.scrollTop = scrollArea.scrollHeight;
    };

    ns.paint = paint;
    paint();
    void loadAgentsAndContext();
  },
};
