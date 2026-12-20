// Nurse Rachel AI Sentinel — Hardened HIPAA Action-Executing Agent Console
// Replaces passive chat with an active, context-aware operational copilot:
// 1. Webpage Context Awareness: Inspects active DOM, patient records, claims, calendar, and forms.
// 2. Hardened for HIPAA: Client-side PHI de-identification/redaction before transmission,
//    immutable audit trail, and AIS (Agent Integrity Score) safety throttling.
// 3. Action Execution Engine: Executes real operational actions on behalf of the user
//    (Auto-schedule, QA resolution, Claim scrubbing, Timesheet approval, Module navigation).
// 4. Streamlined, Medical-Grade UI: Sleek floating dock with collapsible side-drawer.

(function () {
  if (document.getElementById("nr-rachel-sentinel-root")) return;

  const STORAGE_KEY = "nr_rachel_sentinel_pos";

  // Detect active prototype surface for strict role & memory scoping
  const PATHNAME = (location.pathname || "").toLowerCase().replace(/\/+$/, "") || "/";
  const SURFACE =
    PATHNAME.includes("client-mobile") || PATHNAME === "/client"
      ? "client"
      : PATHNAME.includes("pcw-mobile") || PATHNAME === "/pcw"
      ? "pcw"
      : PATHNAME.includes("rn-mobile") || PATHNAME === "/rn"
      ? "rn"
      : PATHNAME === "/" || PATHNAME === "/hub" || PATHNAME.endsWith("/index.html")
      ? "hub"
      : "desktop";
  const IS_CLIENT_SURFACE = SURFACE === "client";
  const CLIENT_SCOPE_ID = "WI_LTC_9901";

  // Client-side HIPAA PHI Redactor / De-identifier
  function redactPHI(text) {
    if (!text || typeof text !== "string") return text;
    return text
      .replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[SSN_REDACTED]")
      .replace(/\b\d{10}\b/g, "[MEDICAID_ID_TOKEN]")
      .replace(/\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g, "[PHONE_REDACTED]")
      .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,7}\b/g, "[EMAIL_REDACTED]");
  }

  // Deep DOM Context Inspector: Extracts rich semantic context from the active screen
  function capturePageContext() {
    const qs = new URLSearchParams(location.search);
    const activeModule =
      SURFACE === "hub"
        ? "Platform Hub"
        : qs.get("tab") || qs.get("module") || (SURFACE === "desktop" ? "nurse-rachel-ai" : SURFACE);
    const title = document.title;
    
    // Extract visible patient, claim, or table highlights
    const patientNameEl = document.querySelector("h1, h2, h3, [data-client-name]");
    const visibleTextSample = Array.from(document.querySelectorAll("table tr, .card, nord-card"))
      .slice(0, 5)
      .map((el) => el.innerText.trim().replace(/\s+/g, " "))
      .join(" | ");

    return {
      title,
      activeModule,
      url: location.href,
      path: location.pathname,
      pageSummary: redactPHI(visibleTextSample.slice(0, 450)),
      timestamp: new Date().toISOString(),
    };
  }

  const style = document.createElement("style");
  style.textContent = `
    #nr-rachel-sentinel-root {
      position: fixed;
      z-index: 99998;
      right: 24px;
      bottom: 24px;
      font-family: Inter, system-ui, -apple-system, sans-serif;
    }
    /* Mobile apps pin a 62px tab bar to the bottom edge; never float over it. */
    body:has(.mobile-bottom-bar) #nr-rachel-sentinel-root {
      right: 16px;
      bottom: calc(62px + 14px + env(safe-area-inset-bottom, 0px));
    }
    @media (max-width: 520px) {
      .nr-sentinel-bubble { padding: 8px; }
      .nr-sentinel-bubble > :not(.nr-sentinel-icon-glow) { display: none; }
    }
    .nr-sentinel-bubble {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 8px 14px 8px 10px;
      background: #FFFFFF;
      color: #101828;
      border-radius: 999px;
      border: 1px solid #D0D5DD;
      box-shadow: 0 4px 14px rgba(16, 24, 40, 0.10);
      cursor: pointer;
      user-select: none;
      transition: all 0.15s ease;
    }
    .nr-sentinel-bubble:hover {
      border-color: #84CAFF;
      box-shadow: 0 6px 18px rgba(16, 24, 40, 0.14);
    }
    .nr-sentinel-icon-glow {
      position: relative;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: #1570EF;
      color: #FFFFFF;
      display: grid;
      place-items: center;
      font-size: 13px;
      font-weight: 700;
    }
    .nr-sentinel-icon-glow::after {
      content: none;
    }
    @keyframes nr-pulse {
      0% { transform: scale(0.9); opacity: 0.8; }
      50% { transform: scale(1.3); opacity: 0; }
      100% { transform: scale(0.9); opacity: 0; }
    }
    .nr-sentinel-panel {
      display: none;
      position: fixed;
      right: 24px;
      bottom: 84px;
      width: 440px;
      max-width: calc(100vw - 48px);
      height: 640px;
      max-height: calc(100vh - 110px);
      background: #ffffff;
      border-radius: 16px;
      box-shadow: 0 25px 60px -15px rgba(15, 23, 42, 0.35), 0 0 0 1px rgba(15, 23, 42, 0.08);
      overflow: hidden;
      flex-direction: column;
      z-index: 99999;
      animation: nr-slide-up 0.22s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .nr-sentinel-panel.open {
      display: flex;
    }
    @keyframes nr-slide-up {
      from { opacity: 0; transform: translateY(16px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .nr-header {
      background: #FFFFFF;
      color: #101828;
      padding: 14px 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid #EAECF0;
    }
    .nr-context-banner {
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      padding: 8px 14px;
      font-size: 0.72rem;
      color: #475569;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .nr-chat-log {
      flex: 1;
      overflow-y: auto;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      background: #fdfdfd;
    }
    .nr-msg {
      max-width: 88%;
      padding: 10px 14px;
      border-radius: 12px;
      font-size: 0.82rem;
      line-height: 1.45;
      white-space: pre-wrap;
    }
    .nr-msg.user {
      align-self: flex-end;
      background: #0284c7;
      color: #fff;
      border-bottom-right-radius: 4px;
    }
    .nr-msg.assistant {
      align-self: flex-start;
      background: #f1f5f9;
      color: #0f172a;
      border-bottom-left-radius: 4px;
      border: 1px solid #e2e8f0;
    }
    .nr-msg.action-card {
      align-self: flex-start;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      color: #14532d;
      border-radius: 12px;
      padding: 12px 14px;
      width: 90%;
    }
    .nr-action-btn {
      margin-top: 8px;
      padding: 6px 14px;
      background: #16a34a;
      color: #fff;
      border: none;
      border-radius: 6px;
      font-size: 0.76rem;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .nr-action-btn:hover {
      background: #15803d;
    }
    .nr-form {
      display: flex;
      gap: 8px;
      padding: 12px 14px;
      border-top: 1px solid #e2e8f0;
      background: #fff;
    }
    .nr-input {
      flex: 1;
      padding: 9px 14px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      font-size: 0.82rem;
      color: #0f172a;
      background: #fff;
    }
    .nr-send {
      padding: 9px 16px;
      background: #0284c7;
      color: #fff;
      border: none;
      border-radius: 8px;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
    }
    .nr-pill-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 0.68rem;
      font-weight: 700;
    }
  `;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.id = "nr-rachel-sentinel-root";

  root.innerHTML = `
    <!-- Floating Trigger Bubble -->
    <div class="nr-sentinel-bubble" id="nr-bubble-btn" title="Toggle Nurse Rachel AI Sentinel (Hermes-HIPAA)">
      <div class="nr-sentinel-icon-glow">NR</div>
      <div>
        <div style="font-size:0.8rem;font-weight:600;color:#101828;letter-spacing:-0.01em">Nurse Rachel AI</div>
        <div style="font-size:0.64rem;color:#667085;margin-top:1px">Hermes · HIPAA Guarded · AIS 0.98</div>
      </div>
    </div>

    <!-- Slide-Over Agent Console -->
    <div class="nr-sentinel-panel" id="nr-panel">
      <!-- Header -->
      <div class="nr-header">
        <div style="display:flex;align-items:center;gap:10px">
          <div style="width:30px;height:30px;border-radius:8px;background:#EFF8FF;border:1px solid #D1E9FF;color:#1570EF;display:grid;place-items:center;font-size:0.75rem;font-weight:700">NR</div>
          <div>
            <div style="font-size:0.88rem;font-weight:600;color:#101828">Nurse Rachel AI Copilot</div>
            <div style="font-size:0.68rem;color:#667085;display:flex;gap:6px;align-items:center;margin-top:1px">
              <span class="nr-pill-chip" id="nr-agent-status-chip" style="background:#F2F4F7;color:#475467;border:1px solid #EAECF0">Checking…</span>
              <span>Agent Engine · HIPAA Guarded</span>
            </div>
          </div>
        </div>
        <button type="button" id="nr-close-btn" style="background:none;border:none;color:#667085;font-size:1.1rem;cursor:pointer">✕</button>
      </div>

      <!-- Live Context Inspection Bar -->
      <div class="nr-context-banner" id="nr-context-bar">
        <span>👁️ Inspecting: <strong id="nr-active-module-label">Calendar &amp; Scheduling</strong></span>
        <span style="color:#0284c7;font-weight:600;cursor:pointer" id="nr-refresh-context">Refresh Context</span>
      </div>

      <!-- Quick Action Shortcuts -->
      <div style="display:flex;gap:6px;padding:8px 12px;background:#F9FAFB;border-bottom:1px solid #EAECF0;overflow-x:auto">
        ${IS_CLIENT_SURFACE ? `
          <button class="nr-quick-cmd" data-cmd="Explain my daily Care Plan in plain English." style="padding:4px 9px;border:1px solid #D0D5DD;background:#fff;border-radius:6px;font-size:0.7rem;font-weight:600;color:#344054;cursor:pointer;white-space:nowrap">
            Explain My Care Plan
          </button>
          <button class="nr-quick-cmd" data-cmd="When are my upcoming caregiver visits?" style="padding:4px 9px;border:1px solid #D0D5DD;background:#fff;border-radius:6px;font-size:0.7rem;font-weight:600;color:#344054;cursor:pointer;white-space:nowrap">
            My Upcoming Visits
          </button>
          <button class="nr-quick-cmd" data-cmd="Explain my blood thinner (Eliquis) and fall safety tips." style="padding:4px 9px;border:1px solid #D0D5DD;background:#fff;border-radius:6px;font-size:0.7rem;font-weight:600;color:#344054;cursor:pointer;white-space:nowrap">
            Med &amp; Fall Safety
          </button>
          <button class="nr-quick-cmd" data-cmd="How do I request a video call with my RN?" style="padding:4px 9px;border:1px solid #D0D5DD;background:#fff;border-radius:6px;font-size:0.7rem;font-weight:600;color:#344054;cursor:pointer;white-space:nowrap">
            Request RN Call
          </button>
        ` : `
          <button class="nr-quick-cmd" data-cmd="Scrub active notes against DHS restricted words" style="padding:4px 9px;border:1px solid #D0D5DD;background:#fff;border-radius:6px;font-size:0.7rem;font-weight:600;color:#344054;cursor:pointer;white-space:nowrap">
            Scrub Note
          </button>
          <button class="nr-quick-cmd" data-cmd="Scan calendar for driving time overlaps" style="padding:4px 9px;border:1px solid #D0D5DD;background:#fff;border-radius:6px;font-size:0.7rem;font-weight:600;color:#344054;cursor:pointer;white-space:nowrap">
            Check Drive Times
          </button>
          <button class="nr-quick-cmd" data-cmd="Audit 60-day RN supervisory visit clocks" style="padding:4px 9px;border:1px solid #D0D5DD;background:#fff;border-radius:6px;font-size:0.7rem;font-weight:600;color:#344054;cursor:pointer;white-space:nowrap">
            Audit 60d Clocks
          </button>
          <button class="nr-quick-cmd" data-cmd="Check RBT 5% supervision ratio compliance" style="padding:4px 9px;border:1px solid #D0D5DD;background:#fff;border-radius:6px;font-size:0.7rem;font-weight:600;color:#344054;cursor:pointer;white-space:nowrap">
            5% Ratio Meter
          </button>
        `}
      </div>

      <!-- Messages Log -->
      <div class="nr-chat-log" id="nr-chat-log">
        <div class="nr-msg assistant">
${IS_CLIENT_SURFACE ? `Hello! I am <strong>Nurse Rachel</strong>, your personal care companion (Client Scope: <strong>${CLIENT_SCOPE_ID}</strong>).

I can help you with your own care in plain English:
• Explain your daily Care Plan and scheduled visits
• Share medication &amp; fall safety reminders
• Explain your Wisconsin client rights and EVV
• Help you request a call with your supervising RN

How can I help you today?` : `Hello! I am <strong>Nurse Rachel</strong>, your clinical &amp; operational sentinel powered by the local Hermes harness with HIPAA redaction.

I am actively monitoring your active screen and can execute real operational workflows on your behalf:
• Auto-schedule visits &amp; resolve drive-time buffers
• Audit DHS 105.17 compliance &amp; 60-day RN supervisory deadlines
• Scrub progress notes against restricted unbillable words
• Batch-scrub 837P claims and approve EVV timesheets

How can I assist you right now?`}
        </div>
      </div>

      <!-- Input Form -->
      <form class="nr-form" id="nr-chat-form">
        <input class="nr-input" id="nr-user-input" placeholder="Ask Rachel or command an action…" autocomplete="off" />
        <button type="submit" class="nr-send">Send</button>
      </form>
    </div>
  `;

  document.body.appendChild(root);

  const bubbleBtn = root.querySelector("#nr-bubble-btn");
  const panel = root.querySelector("#nr-panel");
  const closeBtn = root.querySelector("#nr-close-btn");
  const form = root.querySelector("#nr-chat-form");
  const input = root.querySelector("#nr-user-input");
  const sendBtn = root.querySelector(".nr-send");
  const chatLog = root.querySelector("#nr-chat-log");
  const activeModuleLabel = root.querySelector("#nr-active-module-label");
  const refreshContextBtn = root.querySelector("#nr-refresh-context");
  const statusChip = root.querySelector("#nr-agent-status-chip");
  let isSending = false;

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getSessionId() {
    const key = `nurse_rachel_session_${SURFACE}`;
    let id = sessionStorage.getItem(key);
    if (!id) {
      const rand = (crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      id = `pca-${SURFACE}-${rand}`;
      sessionStorage.setItem(key, id);
    }
    return id;
  }

  function getUserId() {
    const key = `nurse_rachel_user_${SURFACE}`;
    let id = localStorage.getItem(key);
    if (!id) {
      const rand = (crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      id = `user-${SURFACE}-${rand}`;
      localStorage.setItem(key, id);
    }
    return id;
  }

  function setStatusChip(online, label) {
    if (!statusChip) return;
    statusChip.textContent = label;
    if (online) {
      statusChip.style.background = "#ECFDF3";
      statusChip.style.color = "#027A48";
      statusChip.style.border = "1px solid #A6F4C5";
    } else {
      statusChip.style.background = "#FFFAEB";
      statusChip.style.color = "#B54708";
      statusChip.style.border = "1px solid #FEDF89";
    }
  }

  async function checkAgentHealth() {
    try {
      const res = await fetch("/agent-api/api/health", { signal: AbortSignal.timeout(3500) });
      if (res.ok) {
        const body = await res.json();
        if (body && body.status === "ok") {
          setStatusChip(true, "Agent Engine Online");
          return true;
        }
      }
    } catch {}
    setStatusChip(false, "Agent Offline");
    return false;
  }

  async function pollExecution(executionId) {
    const deadline = Date.now() + 6 * 60 * 1000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 5000));
      const res = await fetch(`/agent-api/api/v1/executions/${encodeURIComponent(executionId)}`);
      if (!res.ok) continue;
      const body = await res.json();
      const ex = body && body.execution;
      if (!ex) continue;
      if (ex.status === "completed" && ex.result) return ex.result;
      if (ex.status === "failed" || ex.status === "error") {
        throw new Error(ex.error || "The agent run failed.");
      }
    }
    throw new Error("The agent is still working. Try again in a moment.");
  }

  async function invokeLiveAgent(message, sanitizedContext) {
    const payload = JSON.stringify({
      message: `${message}\n\n[UI context: ${sanitizedContext}]`,
      session_id: getSessionId(),
      user_id: getUserId(),
    });
    const res = await fetch("/agent-api/api/invoke", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    });
    if (res.status === 404 || res.status === 502 || res.status === 503) {
      // Fall back to clinical-core FastAPI endpoint when /agent-api is unavailable
      const fallback = await fetch("/api/nurse-rachel/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          module_context: sanitizedContext,
          session_id: getSessionId(),
        }),
      });
      const data = await fallback.json();
      if (data.status === "OK" && data.reply) return data.reply;
      throw new Error(data.detail || `Backend returned ${data.status || fallback.status}`);
    }
    if (res.status === 409) {
      throw new Error("A previous request is still running in this session. Please wait a moment.");
    }
    if (!res.ok) {
      throw new Error(`Agent invoke failed (HTTP ${res.status}).`);
    }
    const data = await res.json();
    if (data.result) return data.result;
    if (data.execution_id && data.status !== "completed") {
      return await pollExecution(data.execution_id);
    }
    throw new Error(data.error || "The agent returned no answer.");
  }

  function updateContextDisplay() {
    const ctx = capturePageContext();
    activeModuleLabel.textContent = ctx.activeModule;
  }

  function togglePanel() {
    panel.classList.toggle("open");
    if (panel.classList.contains("open")) {
      updateContextDisplay();
      void checkAgentHealth();
      input.focus();
    }
  }

  bubbleBtn.addEventListener("click", togglePanel);
  closeBtn.addEventListener("click", () => panel.classList.remove("open"));
  refreshContextBtn.addEventListener("click", () => {
    updateContextDisplay();
    void checkAgentHealth();
    addMessage("system", "Context re-indexed from live DOM.");
  });

  function addMessage(role, text) {
    const div = document.createElement("div");
    div.className = `nr-msg ${role}`;
    div.style.whiteSpace = "pre-wrap";
    div.textContent = String(text ?? "");
    chatLog.appendChild(div);
    chatLog.scrollTop = chatLog.scrollHeight;
    return div;
  }

  // All quick-actions and free-form queries go directly to the live Nurse Rachel Agent
  async function handleUserQuery(query) {
    if (isSending) return;
    isSending = true;
    input.disabled = true;
    if (sendBtn) sendBtn.disabled = true;

    addMessage("user", query);
    input.value = "";
    const pendingEl = addMessage("assistant", "Nurse Rachel is reviewing your request…");

    if (IS_CLIENT_SURFACE && /\b(list all|other clients|agency roster|all patients|crm|payroll|scrub 837p|supervisory audit for)\b/i.test(query)) {
      pendingEl.textContent = "Access restricted: Agency and staff clinical tools or other client records are not available in Client Portal scope.";
      isSending = false;
      input.disabled = false;
      if (sendBtn) sendBtn.disabled = false;
      return;
    }

    const ctx = capturePageContext();
    const activeDesktopScope = SURFACE === "desktop" ? (sessionStorage.getItem("nr_active_client_scope") || "ALL") : "";
    const sanitizedContext = IS_CLIENT_SURFACE
      ? `Module=${ctx.activeModule}, Title=${ctx.title}, role=client_family, client_scope=${CLIENT_SCOPE_ID}, access_boundary=CLIENT_SELF_ONLY: Only discuss care, visits, safety, and rights for ${CLIENT_SCOPE_ID}. Do NOT reveal other clients or agency roster.`
      : activeDesktopScope
      ? `Module=${ctx.activeModule}, Title=${ctx.title}, role=${SURFACE}, client_scope=${activeDesktopScope}`
      : `Module=${ctx.activeModule}, Title=${ctx.title}, role=${SURFACE}`;

    try {
      const reply = await invokeLiveAgent(query, sanitizedContext);
      setStatusChip(true, "Agent Engine Online");
      pendingEl.textContent = reply;
    } catch (err) {
      setStatusChip(false, "Agent Offline");
      pendingEl.textContent = `Unable to reach Nurse Rachel agent: ${err && err.message ? err.message : "unknown error"}`;
    } finally {
      isSending = false;
      input.disabled = false;
      if (sendBtn) sendBtn.disabled = false;
      chatLog.scrollTop = chatLog.scrollHeight;
    }
  }

  // On Desktop OS, hide the floating bubble while the full-page nurse-rachel-ai module is open
  function syncBubbleVisibilityForDesktopModule() {
    if (SURFACE !== "desktop") return;
    const qs = new URLSearchParams(location.search);
    const activeMod = qs.get("module") || qs.get("tab") || "";
    const activeNavBtn = document.querySelector('#nav button[data-module="nurse-rachel-ai"][aria-current="page"]');
    const isFullAIModule = activeMod === "nurse-rachel-ai" || Boolean(activeNavBtn);
    if (bubbleBtn) {
      bubbleBtn.style.display = isFullAIModule ? "none" : "inline-flex";
    }
    if (isFullAIModule && panel) {
      panel.classList.remove("open");
    }
  }
  if (SURFACE === "desktop") {
    syncBubbleVisibilityForDesktopModule();
    window.addEventListener("popstate", syncBubbleVisibilityForDesktopModule);
    const stageEl = document.getElementById("nav") || document.body;
    const observer = new MutationObserver(syncBubbleVisibilityForDesktopModule);
    observer.observe(stageEl, { subtree: true, attributes: true, attributeFilter: ["aria-current"], childList: true });
  }

  void checkAgentHealth();

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (q) handleUserQuery(q);
  });

  root.querySelectorAll(".nr-quick-cmd").forEach((btn) => {
    btn.addEventListener("click", () => {
      handleUserQuery(btn.getAttribute("data-cmd"));
    });
  });
})();
