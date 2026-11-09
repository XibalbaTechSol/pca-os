// Nurse Rachel AI -- global floating draggable avatar.
// Included once in every app shell (index.html, desktop-os.html,
// rn-mobile.html, pcw-mobile.html, client-mobile.html) so Nurse Rachel is
// reachable from any module, not just the dedicated chat module. Sends the
// page title + active module/tab as context to the real backend
// (POST /api/nurse-rachel/chat), so the AI agent knows what the user is
// currently looking at.
//
// Self-contained on purpose: this has to work identically across all 5
// independently-bundled app shells without assuming any one of them's
// module registry shape, so it reads context generically (document.title +
// the ?tab=/?module= query param) rather than importing each app's own
// state.

(function () {
  if (document.getElementById("nr-rachel-avatar-root")) return; // already mounted

  const STORAGE_KEY = "nr_rachel_avatar_pos";

  function currentModuleContext() {
    const qs = new URLSearchParams(location.search);
    const tab = qs.get("tab") || qs.get("module") || "";
    return `Page: "${document.title}"${tab ? ` | active module/tab: ${tab}` : ""} | path: ${location.pathname}`;
  }

  function loadSavedPosition() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return null;
  }

  function savePosition(pos) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(pos)); } catch {}
  }

  const style = document.createElement("style");
  style.textContent = `
    #nr-rachel-avatar-root { position: fixed; z-index: 99998; right: 24px; bottom: 24px; font-family: Inter, system-ui, sans-serif; }
    #nr-rachel-bubble { width: 56px; height: 56px; border-radius: 50%; background: linear-gradient(135deg, #5e81ac, #81a1c1); box-shadow: 0 8px 24px rgba(0,0,0,.25); display: flex; align-items: center; justify-content: center; font-size: 26px; cursor: grab; user-select: none; color: #fff; border: 2px solid #fff; }
    #nr-rachel-bubble:active { cursor: grabbing; }
    #nr-rachel-panel { display: none; position: absolute; bottom: 68px; right: 0; width: 320px; max-height: 420px; background: #fff; border-radius: 14px; box-shadow: 0 12px 40px rgba(0,0,0,.3); border: 1px solid #e2e8f0; overflow: hidden; flex-direction: column; }
    #nr-rachel-panel.open { display: flex; }
    #nr-rachel-head { background: #0f172a; color: #fff; padding: 10px 14px; font-size: .82rem; font-weight: 600; display: flex; justify-content: space-between; align-items: center; }
    #nr-rachel-head button { background: none; border: none; color: #cbd5e1; cursor: pointer; font-size: 1rem; }
    #nr-rachel-log { flex: 1; overflow-y: auto; padding: 10px; display: flex; flex-direction: column; gap: 8px; font-size: .8rem; background: #f8fafc; }
    #nr-rachel-log .msg { padding: 8px 10px; border-radius: 10px; max-width: 85%; white-space: pre-wrap; }
    #nr-rachel-log .user { align-self: flex-end; background: #5e81ac; color: #fff; }
    #nr-rachel-log .assistant { align-self: flex-start; background: #e2e8f0; color: #0f172a; }
    #nr-rachel-log .system { align-self: flex-start; background: #fef2f2; color: #991b1b; }
    #nr-rachel-form { display: flex; gap: 6px; padding: 8px; border-top: 1px solid #e2e8f0; background: #fff; }
    #nr-rachel-form input { flex: 1; padding: 7px 10px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: .78rem; }
    #nr-rachel-form button { padding: 7px 12px; background: #5e81ac; color: #fff; border: none; border-radius: 8px; font-size: .78rem; font-weight: 600; cursor: pointer; }
  `;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.id = "nr-rachel-avatar-root";
  const saved = loadSavedPosition();
  if (saved) {
    root.style.right = "auto";
    root.style.bottom = "auto";
    root.style.left = saved.left + "px";
    root.style.top = saved.top + "px";
  }

  root.innerHTML = `
    <div id="nr-rachel-panel">
      <div id="nr-rachel-head"><span>\u{1FA7A} Nurse Rachel AI</span><button type="button" id="nr-rachel-close" aria-label="Close">✕</button></div>
      <div id="nr-rachel-log"></div>
      <form id="nr-rachel-form">
        <input id="nr-rachel-input" placeholder="Ask about this screen…" autocomplete="off" />
        <button type="submit">Send</button>
      </form>
    </div>
    <div id="nr-rachel-bubble" title="Ask Nurse Rachel (drag to move)">\u{1FA7A}</div>
  `;
  document.body.appendChild(root);

  const bubble = root.querySelector("#nr-rachel-bubble");
  const panel = root.querySelector("#nr-rachel-panel");
  const log = root.querySelector("#nr-rachel-log");
  const form = root.querySelector("#nr-rachel-form");
  const input = root.querySelector("#nr-rachel-input");
  const closeBtn = root.querySelector("#nr-rachel-close");

  // Drag handling -- a click (no movement) toggles the chat panel instead of dragging.
  let dragging = false, moved = false, startX = 0, startY = 0, origLeft = 0, origTop = 0;

  function onPointerDown(e) {
    dragging = true; moved = false;
    const p = e.touches ? e.touches[0] : e;
    startX = p.clientX; startY = p.clientY;
    const rect = root.getBoundingClientRect();
    origLeft = rect.left; origTop = rect.top;
    document.addEventListener("mousemove", onPointerMove);
    document.addEventListener("mouseup", onPointerUp);
    document.addEventListener("touchmove", onPointerMove, { passive: false });
    document.addEventListener("touchend", onPointerUp);
  }
  function onPointerMove(e) {
    if (!dragging) return;
    const p = e.touches ? e.touches[0] : e;
    const dx = p.clientX - startX, dy = p.clientY - startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
    if (!moved) return;
    e.preventDefault?.();
    const left = Math.min(Math.max(0, origLeft + dx), window.innerWidth - 60);
    const top = Math.min(Math.max(0, origTop + dy), window.innerHeight - 60);
    root.style.right = "auto"; root.style.bottom = "auto";
    root.style.left = left + "px"; root.style.top = top + "px";
  }
  function onPointerUp() {
    dragging = false;
    document.removeEventListener("mousemove", onPointerMove);
    document.removeEventListener("mouseup", onPointerUp);
    document.removeEventListener("touchmove", onPointerMove);
    document.removeEventListener("touchend", onPointerUp);
    if (moved) {
      const rect = root.getBoundingClientRect();
      savePosition({ left: rect.left, top: rect.top });
    } else {
      panel.classList.toggle("open");
      if (panel.classList.contains("open")) input.focus();
    }
  }
  bubble.addEventListener("mousedown", onPointerDown);
  bubble.addEventListener("touchstart", onPointerDown, { passive: true });
  closeBtn.addEventListener("click", () => panel.classList.remove("open"));

  function addMsg(role, text) {
    const div = document.createElement("div");
    div.className = "msg " + role;
    div.textContent = text;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
  }

  let sending = false;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || sending) return;
    input.value = "";
    addMsg("user", text);
    sending = true;
    try {
      const res = await fetch("/api/nurse-rachel/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, module_context: currentModuleContext() }),
      });
      const data = await res.json();
      if (data.status === "OK") addMsg("assistant", data.reply);
      else addMsg("system", `[${data.status}] ${data.detail || "No response."}`);
    } catch (err) {
      addMsg("system", `[ERROR] ${err.message}`);
    }
    sending = false;
  });
})();
