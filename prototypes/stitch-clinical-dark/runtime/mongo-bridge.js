/**
 * Personal Care Agency OS — Stitch Clinical Dark ↔ Live MongoDB Runtime Bridge
 *
 * Injected into all 35 screens under prototypes/stitch-clinical-dark/screens/<slug>/index.html.
 * Connects static Stitch Clinical Obsidian HTML to the live FastAPI + MongoDB backend
 * via same-origin /api/* proxy (serve-apps.mjs -> FastAPI :7005 -> MongoDB Atlas / local).
 *
 * Design rules: strictly sharp 0px–2px geometry, Clinical Obsidian palette:
 *   canvas #080B0F | chrome #0D1117 | surface #121821 | border #1E293B
 *   primary #38BDF8 | teal #14B8A6 | emerald #10B981 | amber #F59E0B | danger #EF4444
 */

const SLUG_TO_SCREEN = {
  "01-referrals": { title: "Referrals & Prior Auth", moduleId: "referrals", collection: "referrals", endpoint: "/api/referrals", listKey: "referrals" },
  "02-care-maximizer": { title: "Care Maximizer", moduleId: "care-maximizer", collection: "care_plans", endpoint: "/api/care-maximizer/questions", listKey: "steps" },
  "03-pcst-gateway": { title: "Wisconsin PCST Gateway", moduleId: "pcst-gateway", collection: "pcst_screens", endpoint: "/api/pcst", listKey: "screens" },
  "04-forms-manager": { title: "Official Forms Manager", moduleId: "forms-manager", collection: "forms", endpoint: "/api/forms", listKey: "forms" },
  "05-nurse-rachel-ai": { title: "Nurse Rachel AI", moduleId: "nurse-rachel-ai", collection: "nurse_rachel_chat_log", endpoint: "/api/nurse-rachel/history", listKey: "messages" },
  "06-ehr": { title: "Clinical EHR Chart", moduleId: "ehr", collection: "clients", endpoint: "/api/ehr/clients", listKey: "clients" },
  "07-crm": { title: "Client CRM & Care Team", moduleId: "crm", collection: "payer_contracts", endpoint: "/api/crm/payer-contracts", listKey: "payer_contracts" },
  "08-vault": { title: "Document Vault", moduleId: "vault", collection: "vault_documents", endpoint: "/api/vault/documents", listKey: "documents" },
  "09-roi-esign": { title: "ROI & E-Signatures", moduleId: "roi-esign", collection: "roi_esign_requests", endpoint: "/api/roi-esign/requests", listKey: "requests" },
  "10-contacts": { title: "Contacts Directory", moduleId: "contacts", collection: "contacts", endpoint: "/api/contacts", listKey: "contacts" },
  "11-fax": { title: "SRFax Cloud", moduleId: "fax", collection: "communications", endpoint: "/api/comms/logs?channel=fax", listKey: "communications" },
  "12-email": { title: "HIPAA Email", moduleId: "email", collection: "communications", endpoint: "/api/comms/logs?channel=email", listKey: "communications" },
  "13-voice": { title: "Voice & Voicemail", moduleId: "voice", collection: "communications", endpoint: "/api/comms/logs?channel=voice", listKey: "communications" },
  "14-video": { title: "Video Calls", moduleId: "video", collection: "communications", endpoint: "/api/comms/logs?channel=video", listKey: "communications" },
  "15-messaging": { title: "Messaging & SMS", moduleId: "messaging", collection: "communications", endpoint: "/api/comms/logs", listKey: "communications", filterFn: (r) => ["sms", "messaging", "internal"].includes((r.channel || "").toLowerCase()) },
  "16-billing": { title: "Billing & Claims", moduleId: "billing", collection: "claims", endpoint: "/api/billing/claims", listKey: "claims" },
  "17-eligibility": { title: "Eligibility (270/271)", moduleId: "eligibility", collection: "referrals", endpoint: "/api/referrals", listKey: "referrals" },
  "18-evv": { title: "Sandata EVV & GPS", moduleId: "evv", collection: "evv_shifts", endpoint: "/api/evv/shifts", listKey: "shifts" },
  "19-background": { title: "Caregiver Background", moduleId: "background", collection: "background_clearances", endpoint: "/api/background/clearances", listKey: "clearances" },
  "20-hr-security": { title: "HR & Credentialing", moduleId: "hr-security", collection: "staff_roster", endpoint: "/api/hr/staff", listKey: "staff" },
  "21-governance": { title: "Governance & DHS RAG", moduleId: "governance", collection: "governance_audits", endpoint: "/api/governance/status", listKey: null },
  "22-npi-registry": { title: "NPI Registry", moduleId: "npi-registry", collection: "agency_settings", endpoint: "/api/agency-settings", listKey: null },
  "23-licensure": { title: "License Verification", moduleId: "licensure", collection: "license_verifications", endpoint: "/api/licensure/", listKey: "verifications" },
  "24-claims-documents": { title: "Claim Forms & XML", moduleId: "claims-documents", collection: "claims", endpoint: "/api/billing/claims", listKey: "claims" },
  "25-settings": { title: "Settings", moduleId: "settings", collection: "agency_settings", endpoint: "/api/agency-settings", listKey: null },
  "wf-01-referral-intake-wizard": { title: "Referral Intake Wizard", moduleId: "referrals", collection: "referrals", endpoint: "/api/referrals", listKey: "referrals" },
  "wf-02-acroform-pdf-studio": { title: "AcroForm PDF Studio", moduleId: "forms-manager", collection: "forms", endpoint: "/api/forms/catalog", listKey: "catalog" },
  "wf-03-ehr-patient-chart": { title: "EHR Patient Chart", moduleId: "ehr", collection: "clients", endpoint: "/api/ehr/c-arthur", listKey: null },
  "wf-04-day61-recoupment-rescue": { title: "Day-61 Recoupment Rescue", moduleId: "billing", collection: "claims", endpoint: "/api/billing/claims", listKey: "claims" },
  "wf-05-evv-geofence-resolver": { title: "EVV Geofence Resolver", moduleId: "evv", collection: "evv_shifts", endpoint: "/api/evv/shifts", listKey: "shifts" },
  "wf-06-roi-cms485-packet-dispatch": { title: "ROI & CMS-485 Dispatch", moduleId: "roi-esign", collection: "roi_esign_requests", endpoint: "/api/roi-esign/requests", listKey: "requests" },
  "wf-07-telehealth-ambient-scribe": { title: "Telehealth Ambient Scribe", moduleId: "video", collection: "communications", endpoint: "/api/comms/logs", listKey: "communications" },
  "wf-08-caregiver-id-ocr-doj": { title: "Caregiver ID OCR & DOJ", moduleId: "background", collection: "background_clearances", endpoint: "/api/background/clearances", listKey: "clearances" },
  "wf-09-dqa-surveyor-audit-binder": { title: "DQA Audit Binder Export", moduleId: "governance", collection: "governance_audits", endpoint: "/api/governance/status", listKey: null },
  "wf-10-enterprise-sso-persona-gateway": { title: "Enterprise SSO Gateway", moduleId: "auth", collection: "audit_logs", endpoint: "/api/system/audit-logs?limit=25", listKey: "logs" },
  "26-dashboard": { title: "Agency Operations Dashboard", moduleId: "dashboard", collection: "clients", endpoint: "/api/system/stats", listKey: null },
  "27-calendar": { title: "Nurse Visits Calendar", moduleId: "calendar", collection: "calendar_sessions", endpoint: "/api/calendar/sessions", listKey: "sessions" },
  "28-scheduling-payroll": { title: "Scheduling & Payroll Operations", moduleId: "scheduling-payroll", collection: "pcw_shifts_schedule", endpoint: "/api/operations/schedule", listKey: "shifts" },
  "29-generative-ui-studio": { title: "Generative UI Studio", moduleId: "generative-ui", collection: "openui_artifacts", endpoint: "/api/openui/artifacts", listKey: "artifacts" },
  "30-integrity-pilot": { title: "Integrity Protocol Pilot Console", moduleId: "integrity", collection: "audit_logs", endpoint: "/api/system/audit-logs?limit=25", listKey: "logs" },
  "31-signin-sso": { title: "Operator Sign-In & SSO", moduleId: "auth", collection: "agency_users", endpoint: "/api/auth/users", listKey: "users" },
  "32-landing": { title: "Platform Landing", moduleId: "landing", collection: "agency_settings", endpoint: "/api/agency-settings", listKey: null },
  "33-cortex-telemetry": { title: "Cortex Telemetry Console", moduleId: "cortex", collection: "audit_logs", endpoint: "/api/system/stats", listKey: null },
  "34-artifacts": { title: "Artifacts Workspace", moduleId: "artifacts", collection: "openui_artifacts", endpoint: "/api/openui/artifacts", listKey: "artifacts" },
  "35-openui-playground": { title: "OpenUI Playground", moduleId: "openui", collection: "openui_artifacts", endpoint: "/api/openui/artifacts", listKey: "artifacts" },
  "36-openui-workspace": { title: "OpenUI Clinical Workspace", moduleId: "openui", collection: "openui_artifacts", endpoint: "/api/openui/artifacts", listKey: "artifacts" },
};

/** Resolve a screen slug, falling back to its base screen for state variants
 *  (`01-referrals--empty` -> `01-referrals`). */
function metaFor(slug) {
  if (SLUG_TO_SCREEN[slug]) return SLUG_TO_SCREEN[slug];
  const base = String(slug || "").split("--")[0];
  return SLUG_TO_SCREEN[base] || null;
}

const NAV_KEYWORDS = [
  ["referrals", "01-referrals"],
  ["prior auth", "01-referrals"],
  ["assignment_ind", "01-referrals"],
  ["care maximizer", "02-care-maximizer"],
  ["pcst", "03-pcst-gateway"],
  ["forms", "04-forms-manager"],
  ["nurse rachel", "05-nurse-rachel-ai"],
  ["client roster", "06-ehr"],
  ["groups", "06-ehr"],
  ["ehr", "06-ehr"],
  ["care plans", "wf-03-ehr-patient-chart"],
  ["e-mar", "wf-03-ehr-patient-chart"],
  ["medical_services", "wf-03-ehr-patient-chart"],
  ["crm", "07-crm"],
  ["vault", "08-vault"],
  ["roi", "09-roi-esign"],
  ["e-sign", "09-roi-esign"],
  ["contacts", "10-contacts"],
  ["fax", "11-fax"],
  ["srfax", "11-fax"],
  ["email", "12-email"],
  ["voice", "13-voice"],
  ["video", "14-video"],
  ["telehealth", "14-video"],
  ["messaging", "15-messaging"],
  ["secure messaging", "15-messaging"],
  ["sms", "15-messaging"],
  ["chat", "15-messaging"],
  ["billing", "16-billing"],
  ["receipt_long", "16-billing"],
  ["eligibility", "17-eligibility"],
  ["evv", "18-evv"],
  ["schedule", "18-evv"],
  ["caregiver background", "19-background"],
  ["background", "19-background"],
  ["badge", "19-background"],
  ["hr &", "20-hr-security"],
  ["credential", "20-hr-security"],
  ["compliance", "21-governance"],
  ["dhs 105.17", "21-governance"],
  ["verified_user", "21-governance"],
  ["governance", "21-governance"],
  ["audit", "wf-09-dqa-surveyor-audit-binder"],
  ["hermes", "wf-09-dqa-surveyor-audit-binder"],
  ["security", "wf-09-dqa-surveyor-audit-binder"],
  ["npi", "22-npi-registry"],
  ["licensure", "23-licensure"],
  ["license", "23-licensure"],
  ["claim forms", "24-claims-documents"],
  ["xml", "24-claims-documents"],
  ["settings", "25-settings"],
  ["agency dashboard", "26-dashboard"],
  ["dashboard", "26-dashboard"],
  ["calendar", "27-calendar"],
  ["scheduling", "28-scheduling-payroll"],
  ["payroll", "28-scheduling-payroll"],
  ["generative ui", "29-generative-ui-studio"],
  ["integrity", "30-integrity-pilot"],
  ["sso", "31-signin-sso"],
  ["sign-in", "31-signin-sso"],
  ["sign in", "31-signin-sso"],
  ["landing", "32-landing"],
  ["cortex", "33-cortex-telemetry"],
  ["artifacts", "34-artifacts"],
  ["openui", "35-openui-playground"],
  ["playground", "35-openui-playground"],
];

function detectSlug() {
  const m = location.pathname.match(/\/screens\/([^/]+)\//);
  return m ? m[1] : "01-referrals";
}

function escapeHtml(val) {
  return String(val ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function apiFetch(url, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(data?.detail || data?.error || `HTTP ${res.status}`);
  }
  return data;
}

function navigateToScreen(slug) {
  if (!slug || !metaFor(slug)) return;
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ type: "pca-nav", slug }, "*");
  } else {
    location.href = `../${slug}/index.html`;
  }
}

function wireSidebarNav() {
  const candidates = document.querySelectorAll("aside a, nav a, aside button, nav button, header button");
  candidates.forEach((el) => {
    if (el.dataset.pcaWired) return;
    if (el.closest("#pca-mongo-drawer, #pca-mongo-dock, #pca-app-switcher")) return;
    const rawText = (el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
    const aria = (el.getAttribute("aria-label") || el.getAttribute("title") || "").trim().toLowerCase();
    const text = rawText || aria;
    if (!text || text.length > 56) return;
    if (text.includes("switch app")) return;
    for (const [kw, targetSlug] of NAV_KEYWORDS) {
      if (text === kw || text.includes(kw)) {
        // Skip header buttons unless they are clearly icon/nav buttons like settings
        if (el.tagName === "BUTTON" && el.closest("header") && kw !== "settings") continue;
        el.dataset.pcaWired = "1";
        el.addEventListener("click", (e) => {
          const href = el.getAttribute("href");
          if (!href || href === "#" || href.startsWith("javascript")) {
            e.preventDefault();
            navigateToScreen(targetSlug);
          }
        });
        break;
      }
    }
  });
}

let floatingToastTimer = null;
function showFloatingToast(msg, isErr = false, link = null) {
  let el = document.getElementById("pca-floating-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "pca-floating-toast";
    document.body.appendChild(el);
  }
  el.className = isErr ? "err show" : "show";
  el.innerHTML = `<span>${escapeHtml(msg)}</span>${link ? ` <a href="${escapeHtml(link.href)}" target="_blank" rel="noopener">${escapeHtml(link.label)} ↗</a>` : ""}`;
  clearTimeout(floatingToastTimer);
  floatingToastTimer = setTimeout(() => el.classList.remove("show"), 4500);
}

function toggleAppSwitcher(anchorEl) {
  let pop = document.getElementById("pca-app-switcher");
  if (pop) {
    pop.remove();
    return;
  }
  const rect = anchorEl.getBoundingClientRect();
  pop = document.createElement("div");
  pop.id = "pca-app-switcher";
  const apps = [
    { label: "Clinical Obsidian Dark Gallery (35)", url: "/stitch-clinical-dark/", tag: "DARK" },
    { label: "Agency Desktop Cloud OS", url: "/agency", tag: "7001" },
    { label: "RN Field Companion Mobile", url: "/rn", tag: "7002" },
    { label: "PCW Field & Job Portal", url: "/pcw", tag: "7003" },
    { label: "Client & Family Care Portal", url: "/client", tag: "7004" },
    { label: "Platform Hub & Router", url: "/hub", tag: "HUB" },
  ];
  pop.innerHTML = `
    <div class="pca-sw-h"><span>SWITCH APPLICATION</span><button type="button" id="pca-sw-close">✕</button></div>
    ${apps.map((a) => `<a class="pca-sw-item" href="${a.url}" data-app-url="${a.url}"><span>${escapeHtml(a.label)}</span><span class="pca-badge">${escapeHtml(a.tag)}</span></a>`).join("")}
  `;
  pop.style.top = `${Math.min(window.innerHeight - 280, rect.bottom + 6)}px`;
  pop.style.left = `${Math.max(12, Math.min(window.innerWidth - 312, rect.left))}px`;
  document.body.appendChild(pop);
  pop.querySelector("#pca-sw-close").onclick = () => pop.remove();
  pop.querySelectorAll(".pca-sw-item").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      const url = link.dataset.appUrl;
      pop.remove();
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: "pca-open-app", url }, "*");
      } else {
        window.location.href = url;
      }
    });
  });
  setTimeout(() => {
    const onOutside = (ev) => {
      if (!pop.contains(ev.target) && ev.target !== anchorEl) {
        pop.remove();
        document.removeEventListener("click", onOutside);
      }
    };
    document.addEventListener("click", onOutside);
  }, 10);
}

function wirePageActions(drawer, meta, refreshAll, showToast) {
  document.addEventListener("click", async (e) => {
    const el = e.target.closest("a, button");
    if (!el) return;
    if (el.closest("#pca-mongo-drawer, #pca-mongo-dock, #pca-app-switcher, #pca-floating-toast")) return;
    if (el.dataset.pcaWired) return;

    const href = el.getAttribute("href");
    const isDeadHref = el.tagName === "A" && (!href || href === "#" || href.startsWith("javascript"));
    const label = (el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();

    if (isDeadHref) {
      e.preventDefault();
    }

    // Switch App popover
    if (label.includes("switch app")) {
      e.preventDefault();
      toggleAppSwitcher(el);
      return;
    }

    // Cross-screen navigation CTAs
    if (label.includes("open chart")) {
      e.preventDefault();
      navigateToScreen("wf-03-ehr-patient-chart");
      return;
    }
    if (label.includes("open studio")) {
      e.preventDefault();
      navigateToScreen("wf-02-acroform-pdf-studio");
      return;
    }
    if (label.includes("schedule rn")) {
      e.preventDefault();
      navigateToScreen("03-pcst-gateway");
      return;
    }
    if (label.includes("open evv")) {
      e.preventDefault();
      navigateToScreen("18-evv");
      return;
    }

    // Live MongoDB-backed quick CTAs
    if (label.includes("autofill pdf") || label.includes("autofill forms") || label.includes("fill form pdf")) {
      e.preventDefault();
      try {
        const res = await apiFetch("/api/forms/autofill", {
          method: "POST",
          body: JSON.stringify({ form_id: "F-11018", client_id: "c-arthur" }),
        });
        showFloatingToast(`Autofilled ${res.form_id} · ${res.sha256_seal}`, false, {
          href: "/api/forms/render-live?form_id=F-11018&client_id=c-arthur",
          label: "Open PDF",
        });
      } catch (err) {
        showFloatingToast(`Autofill failed: ${err.message}`, true);
      }
      return;
    }
    if (label.includes("download pdf")) {
      e.preventDefault();
      window.open("/api/forms/render-live?form_id=F-11018&client_id=c-arthur", "_blank", "noopener");
      showFloatingToast("Opened live sealed F-11018 PDF");
      return;
    }
    if (label.includes("run 270/271") || label.includes("verify mid") || label.includes("inspect raw 271")) {
      e.preventDefault();
      try {
        const list = await apiFetch("/api/referrals");
        if (list.referrals?.length) {
          const r = await apiFetch(`/api/referrals/${list.referrals[0].id}/verify-271`, { method: "POST" });
          showFloatingToast(`270/271 (${list.referrals[0].name}): ${r.status}`);
          showToast(`270/271 Check (${list.referrals[0].name}): ${r.status}`);
        }
      } catch (err) {
        showFloatingToast(`271 check failed: ${err.message}`, true);
      }
      drawer.classList.add("open");
      refreshAll();
      return;
    }
    if (label.includes("launch room")) {
      e.preventDefault();
      try {
        const r = await apiFetch("/api/comms/video/room", {
          method: "POST",
          body: JSON.stringify({ client_id: "c-arthur", provider_name: "Patricia Nolan, RN" }),
        });
        showFloatingToast(`Telehealth room ready: ${r.room_id}`);
        showToast(`WebRTC room saved: ${r.room_id}`);
      } catch (err) {
        showFloatingToast(`Room launch failed: ${err.message}`, true);
      }
      return;
    }
    if (label.includes("populate agency profile")) {
      e.preventDefault();
      try {
        await apiFetch("/api/system/settings", {
          method: "PUT",
          body: JSON.stringify({ legal_name: "Lakeshore Health Services LLC", npi: "1942008811", phone: "(414) 555-0140" }),
        });
        showFloatingToast("Agency profile synced to MongoDB");
      } catch (err) {
        showFloatingToast(`Profile sync failed: ${err.message}`, true);
      }
      return;
    }

    // Fallback for dead href="#" or unhandled operational action labels so nothing fails silently
    const fallbackActions = ["re-verify", "audit credentials", "view certificate", "resend", "link to ehr", "assign pcw", "call", "inspect"];
    if (isDeadHref || fallbackActions.some((k) => label === k || label.startsWith(k + " "))) {
      drawer.classList.add("open");
      await refreshAll();
      showFloatingToast(`Loaded live ${meta.collection} data for "${(el.textContent || "").trim().slice(0, 28)}"`);
    }
  });
}

function injectStyles() {
  if (document.getElementById("pca-mongo-bridge-css")) return;
  const style = document.createElement("style");
  style.id = "pca-mongo-bridge-css";
  style.textContent = `
    #pca-mongo-dock {
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 9998;
      display: flex;
      align-items: stretch;
      font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
      font-size: 11px;
      border: 1px solid #1E293B;
      background: #0D1117;
      color: #F1F5F9;
      box-shadow: 0 10px 30px rgba(0,0,0,0.65);
    }
    #pca-mongo-dock button {
      border: 0;
      background: transparent;
      color: #F1F5F9;
      padding: 8px 12px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 8px;
      font-family: inherit;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }
    #pca-mongo-dock button:hover {
      background: #161E29;
      color: #38BDF8;
    }
    .pca-dot {
      width: 7px;
      height: 7px;
      display: inline-block;
      background: #F59E0B;
    }
    .pca-dot.ok { background: #10B981; }
    .pca-dot.err { background: #EF4444; }
    #pca-mongo-drawer {
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      width: 460px;
      max-width: 96vw;
      z-index: 9999;
      background: #080B0F;
      border-left: 1px solid #1E293B;
      display: none;
      flex-direction: column;
      color: #F1F5F9;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      font-size: 12px;
      box-shadow: -16px 0 40px rgba(0,0,0,0.75);
    }
    #pca-mongo-drawer.open { display: flex; }
    #pca-mongo-drawer *, #pca-mongo-dock * { border-radius: 0px !important; box-sizing: border-box; }
    .pca-hdr {
      padding: 12px 14px;
      background: #0D1117;
      border-bottom: 1px solid #1E293B;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .pca-hdr-title {
      font-family: 'IBM Plex Sans', sans-serif;
      font-size: 13px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    .pca-hdr-sub {
      font-family: 'JetBrains Mono', monospace;
      font-size: 10px;
      color: #94A3B8;
      margin-top: 2px;
    }
    .pca-btn {
      background: #121821;
      border: 1px solid #1E293B;
      color: #F1F5F9;
      padding: 6px 10px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 10.5px;
      font-weight: 600;
      cursor: pointer;
      text-transform: uppercase;
    }
    .pca-btn:hover { border-color: #38BDF8; color: #38BDF8; }
    .pca-btn.primary { background: #0C2A3B; border-color: #38BDF8; color: #38BDF8; }
    .pca-btn.primary:hover { background: #38BDF8; color: #080B0F; }
    .pca-btn.teal { background: #082926; border-color: #14B8A6; color: #14B8A6; }
    .pca-btn.danger { border-color: #EF4444; color: #EF4444; }
    .pca-body {
      flex: 1;
      overflow-y: auto;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .pca-sec {
      border: 1px solid #1E293B;
      background: #0D1117;
    }
    .pca-sec-h {
      padding: 7px 10px;
      border-bottom: 1px solid #1E293B;
      background: #121821;
      font-family: 'JetBrains Mono', monospace;
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #38BDF8;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .pca-sec-b { padding: 10px; }
    .pca-kv {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 6px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 10.5px;
    }
    .pca-kv > div {
      background: #080B0F;
      border: 1px solid #1E293B;
      padding: 6px 8px;
    }
    .pca-kv label { display: block; font-size: 9px; color: #64748B; text-transform: uppercase; }
    .pca-row {
      border: 1px solid #1E293B;
      background: #080B0F;
      padding: 8px;
      margin-bottom: 6px;
    }
    .pca-row:last-child { margin-bottom: 0; }
    .pca-row-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      margin-bottom: 3px;
    }
    .pca-mono { font-family: 'JetBrains Mono', monospace; font-size: 10px; color: #94A3B8; }
    .pca-badge {
      font-family: 'JetBrains Mono', monospace;
      font-size: 9px;
      padding: 1px 5px;
      border: 1px solid #1E293B;
      color: #14B8A6;
      text-transform: uppercase;
      white-space: nowrap;
    }
    .pca-field { margin-bottom: 7px; }
    .pca-field label {
      display: block;
      font-family: 'JetBrains Mono', monospace;
      font-size: 9.5px;
      color: #94A3B8;
      text-transform: uppercase;
      margin-bottom: 3px;
    }
    .pca-input, .pca-select, .pca-textarea {
      width: 100%;
      background: #080B0F;
      border: 1px solid #1E293B;
      color: #F1F5F9;
      padding: 6px 8px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 11px;
      outline: none;
    }
    .pca-input:focus, .pca-select:focus, .pca-textarea:focus { border-color: #38BDF8; }
    .pca-toast {
      padding: 7px 10px;
      border: 1px solid #14B8A6;
      background: #082926;
      color: #71F8E4;
      font-family: 'JetBrains Mono', monospace;
      font-size: 10.5px;
      word-break: break-word;
    }
    .pca-toast.err { border-color: #EF4444; background: #2D0D0D; color: #FFB4AB; }
    .pca-pre {
      margin: 0;
      max-height: 220px;
      overflow: auto;
      background: #080B0F;
      border: 1px solid #1E293B;
      padding: 8px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 10px;
      color: #94A3B8;
      white-space: pre-wrap;
    }
    #pca-floating-toast {
      position: fixed;
      left: 16px;
      bottom: 16px;
      z-index: 10000;
      max-width: 440px;
      padding: 8px 12px;
      background: #0D1117;
      border: 1px solid #14B8A6;
      color: #71F8E4;
      font-family: 'JetBrains Mono', monospace;
      font-size: 11px;
      box-shadow: 0 10px 28px rgba(0,0,0,0.7);
      display: none;
      align-items: center;
      gap: 8px;
      border-radius: 0px !important;
    }
    #pca-floating-toast.show { display: flex; }
    #pca-floating-toast.err { border-color: #EF4444; color: #FFB4AB; background: #2D0D0D; }
    #pca-floating-toast a { color: #38BDF8; text-decoration: underline; white-space: nowrap; }
    #pca-app-switcher {
      position: fixed;
      z-index: 10001;
      width: 300px;
      background: #0D1117;
      border: 1px solid #1E293B;
      box-shadow: 0 14px 36px rgba(0,0,0,0.8);
      font-family: 'Inter', sans-serif;
      border-radius: 0px !important;
    }
    #pca-app-switcher * { border-radius: 0px !important; box-sizing: border-box; }
    .pca-sw-h {
      padding: 8px 10px;
      background: #121821;
      border-bottom: 1px solid #1E293B;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: 'JetBrains Mono', monospace;
      font-size: 10px;
      font-weight: 600;
      color: #38BDF8;
    }
    .pca-sw-h button { background: transparent; border: 0; color: #94A3B8; cursor: pointer; font-size: 12px; }
    .pca-sw-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      border-bottom: 1px solid #1E293B;
      color: #F1F5F9;
      text-decoration: none;
      font-size: 11.5px;
    }
    .pca-sw-item:last-child { border-bottom: 0; }
    .pca-sw-item:hover { background: #161E29; color: #38BDF8; }
  `;
  document.head.appendChild(style);
}

function summarizeRecord(item) {
  const title = item.name || item.title || item.claim_number || item.staff_name || item.recipient_name || item.subject || item.client_name || item.id || "Record";
  const badge = item.stage || item.status || item.overall_status || item.category || item.channel || item.role || "";
  const id = item.id || item.claim_number || item.shift_id || item.slug || "";
  const details = [];
  if (item.medicaid_id) details.push(`MID: ${item.medicaid_id}`);
  if (item.billed_amount != null) details.push(`$${Number(item.billed_amount).toFixed(2)}`);
  if (item.units != null) details.push(`${item.units}u`);
  if (item.total_weekly_hours != null) details.push(`${item.total_weekly_hours}h/wk`);
  if (item.weekly_hours != null) details.push(`${item.weekly_hours}h/wk`);
  if (item.phone) details.push(item.phone);
  if (item.email) details.push(item.email);
  if (item.file_hash) details.push(item.file_hash);
  if (item.geofence_status) details.push(item.geofence_status);
  if (item.form_number) details.push(item.form_number);
  if (item.recipient) details.push(`To: ${item.recipient}`);
  return { title, badge, id, sub: details.slice(0, 3).join(" · ") };
}

function buildActionMarkup(meta, slug) {
  const m = meta.moduleId;
  if (m === "referrals" || m === "eligibility") {
    return `
      <form id="pca-action-form">
        <div class="pca-field"><label>Patient Name</label><input class="pca-input" name="name" placeholder="Eleanor Vance" required /></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <div class="pca-field"><label>Medicaid ID (10 digits)</label><input class="pca-input" name="medicaid_id" value="4490991122" /></div>
          <div class="pca-field"><label>Weekly Hours</label><input class="pca-input" name="weekly_hours" type="number" value="28" /></div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="submit" class="pca-btn primary">Create Referral</button>
          <button type="button" class="pca-btn teal" id="pca-btn-271">Verify Latest 271</button>
        </div>
      </form>`;
  }
  if (m === "contacts") {
    return `
      <form id="pca-action-form">
        <div class="pca-field"><label>Full Name</label><input class="pca-input" name="name" placeholder="Dr. Maya Patel, MD" required /></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <div class="pca-field"><label>Category</label><select class="pca-select" name="category"><option>Physician</option><option>Payer</option><option>Hospital</option><option>Regulatory</option><option>Caregiver</option></select></div>
          <div class="pca-field"><label>Phone</label><input class="pca-input" name="phone" value="(414) 555-0188" /></div>
        </div>
        <div class="pca-field"><label>Organization</label><input class="pca-input" name="organization" value="Froedtert Health" /></div>
        <button type="submit" class="pca-btn primary">Save Contact to MongoDB</button>
      </form>`;
  }
  if (m === "settings") {
    return `
      <form id="pca-action-form">
        <div class="pca-field"><label>Agency Legal Name</label><input class="pca-input" name="legal_name" id="pca-set-name" /></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <div class="pca-field"><label>NPI</label><input class="pca-input" name="npi" id="pca-set-npi" /></div>
          <div class="pca-field"><label>Medicaid Provider #</label><input class="pca-input" name="medicaid_provider_no" id="pca-set-med" /></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <div class="pca-field"><label>Phone</label><input class="pca-input" name="phone" id="pca-set-phone" /></div>
          <div class="pca-field"><label>Fax</label><input class="pca-input" name="fax" id="pca-set-fax" /></div>
        </div>
        <button type="submit" class="pca-btn primary">Save Settings to MongoDB</button>
      </form>`;
  }
  if (m === "evv") {
    return `
      <form id="pca-action-form">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <div class="pca-field"><label>Client ID</label><input class="pca-input" name="client_id" value="c-arthur" /></div>
          <div class="pca-field"><label>Caregiver</label><input class="pca-input" name="caregiver_name" value="Dana Whitfield, PCW" /></div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="submit" class="pca-btn primary">Clock In</button>
          <button type="button" class="pca-btn teal" id="pca-btn-sandata">Sync Sandata</button>
        </div>
      </form>`;
  }
  if (m === "billing" || m === "claims-documents") {
    return `
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button type="button" class="pca-btn primary" id="pca-btn-new-claim">Create Draft Claim (c-arthur)</button>
        <button type="button" class="pca-btn teal" id="pca-btn-scrub">Scrub Latest Claim</button>
        <button type="button" class="pca-btn" id="pca-btn-kpis">Refresh KPIs</button>
      </div>`;
  }
  if (m === "forms-manager") {
    return `
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button type="button" class="pca-btn primary" id="pca-btn-autofill">Autofill F-11018</button>
        <button type="button" class="pca-btn teal" id="pca-btn-batch-forms">Batch 5-Form Packet</button>
        <a class="pca-btn" href="/api/forms/render-live?form_id=F-11018&client_id=c-arthur" target="_blank" rel="noopener">Open Live PDF ↗</a>
      </div>`;
  }
  if (m === "pcst-gateway") {
    return `
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button type="button" class="pca-btn primary" id="pca-btn-pcst">Submit PCST F-11133 (c-arthur)</button>
      </div>`;
  }
  if (m === "care-maximizer") {
    return `
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button type="button" class="pca-btn primary" id="pca-btn-max">Calculate Max T1019 Hours</button>
      </div>`;
  }
  if (m === "ehr") {
    return `
      <form id="pca-action-form">
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">
          <div class="pca-field"><label>Systolic</label><input class="pca-input" name="systolic_bp" type="number" value="128" /></div>
          <div class="pca-field"><label>Diastolic</label><input class="pca-input" name="diastolic_bp" type="number" value="76" /></div>
          <div class="pca-field"><label>Glucose</label><input class="pca-input" name="blood_glucose_mg_dl" type="number" value="112" /></div>
        </div>
        <button type="submit" class="pca-btn primary">Log Vitals (c-arthur)</button>
      </form>`;
  }
  if (m === "vault") {
    return `
      <form id="pca-action-form">
        <div class="pca-field"><label>Document Title</label><input class="pca-input" name="title" value="DQA_Supervisory_Note.pdf" required /></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="submit" class="pca-btn primary">Upload & Seal</button>
          <button type="button" class="pca-btn teal" id="pca-btn-verify-vault">Verify Ledger</button>
        </div>
      </form>`;
  }
  if (m === "roi-esign") {
    return `
      <form id="pca-action-form">
        <div class="pca-field"><label>Recipient Name</label><input class="pca-input" name="recipient_name" value="Walter Kowalski" required /></div>
        <div class="pca-field"><label>Form Type</label><input class="pca-input" name="form_type" value="F-82009 HIPAA Release of Information" /></div>
        <button type="submit" class="pca-btn primary">Dispatch Magic Link</button>
      </form>`;
  }
  if (m === "background") {
    return `
      <form id="pca-action-form">
        <div class="pca-field"><label>Staff Name</label><input class="pca-input" name="staff_name" placeholder="Jordan Blake" required /></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="submit" class="pca-btn primary">Order BID F-00180</button>
          <button type="button" class="pca-btn teal" id="pca-btn-oig">Run OIG/SAM Sweep</button>
        </div>
      </form>`;
  }
  if (m === "hr-security") {
    return `
      <form id="pca-action-form">
        <div class="pca-field"><label>Staff Name</label><input class="pca-input" name="name" placeholder="Morgan Reed, PCW" required /></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <div class="pca-field"><label>Email</label><input class="pca-input" name="email" value="morgan@agency.org" /></div>
          <div class="pca-field"><label>Phone</label><input class="pca-input" name="phone" value="(414) 555-0192" /></div>
        </div>
        <button type="submit" class="pca-btn primary">Onboard Staff</button>
      </form>`;
  }
  if (m === "governance") {
    return `
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button type="button" class="pca-btn primary" id="pca-btn-sweep">Deficiency Sweep</button>
        <button type="button" class="pca-btn teal" id="pca-btn-binder">Generate DQA Binder</button>
      </div>`;
  }
  if (m === "licensure") {
    return `
      <form id="pca-action-form">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <div class="pca-field"><label>Staff Name</label><input class="pca-input" name="staff_name" value="Patricia Nolan, RN" required /></div>
          <div class="pca-field"><label>License #</label><input class="pca-input" name="license_number" value="184920-30" /></div>
        </div>
        <button type="submit" class="pca-btn primary">Record QuickConfirm Check</button>
      </form>`;
  }
  if (["fax", "email", "voice", "video", "messaging"].includes(m)) {
    return `
      <form id="pca-action-form">
        <div class="pca-field"><label>Recipient</label><input class="pca-input" name="recipient_name" value="Dr. Robert Chen, MD" required /></div>
        <div class="pca-field"><label>Message / Reason</label><input class="pca-input" name="text" value="Follow-up on CMS-485 Plan of Care signature" required /></div>
        <button type="submit" class="pca-btn primary">${m === "video" ? "Create WebRTC Room" : `Log ${m.toUpperCase()} Dispatch`}</button>
      </form>`;
  }
  if (m === "nurse-rachel-ai") {
    return `
      <form id="pca-action-form">
        <div class="pca-field"><label>Ask Nurse Rachel AI</label><input class="pca-input" name="message" placeholder="Summarize DHS 107.112 60-day visit rule" required /></div>
        <button type="submit" class="pca-btn primary">Send Turn</button>
      </form>`;
  }
  if (m === "npi-registry") {
    return `
      <form id="pca-action-form">
        <div class="pca-field"><label>NPI or Org Name</label><input class="pca-input" name="query" value="1942008811" required /></div>
        <button type="submit" class="pca-btn primary">Lookup NPPES Registry</button>
      </form>`;
  }
  if (slug === "wf-10-enterprise-sso-persona-gateway") {
    return `
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button type="button" class="pca-btn primary" data-persona="Patricia Nolan, RN">Switch: RN</button>
        <button type="button" class="pca-btn teal" data-persona="Dana Whitfield, PCW">Switch: PCW</button>
        <button type="button" class="pca-btn" data-persona="Agency Administrator">Switch: Admin</button>
      </div>`;
  }
  return `<div class="pca-mono">Read-only telemetry view bound to collection <b>${escapeHtml(meta.collection)}</b>.</div>`;
}

async function init() {
  const slug = detectSlug();
  const meta = metaFor(slug) || { title: slug, moduleId: "system", collection: "clients", endpoint: "/api/system/stats", listKey: null };

  injectStyles();
  wireSidebarNav();

  const dock = document.createElement("div");
  dock.id = "pca-mongo-dock";
  dock.innerHTML = `
    <button type="button" id="pca-mongo-toggle" title="Open live MongoDB data & actions drawer">
      <span class="pca-dot" id="pca-dot"></span>
      <span id="pca-dock-label">MONGODB · CONNECTING</span>
    </button>
  `;
  document.body.appendChild(dock);

  const drawer = document.createElement("aside");
  drawer.id = "pca-mongo-drawer";
  drawer.innerHTML = `
    <div class="pca-hdr">
      <div>
        <div class="pca-hdr-title">${escapeHtml(meta.title)} — MongoDB Live</div>
        <div class="pca-hdr-sub">${escapeHtml(slug)} → ${escapeHtml(meta.collection)}</div>
      </div>
      <div style="display:flex;gap:6px">
        <button type="button" class="pca-btn" id="pca-refresh">Refresh</button>
        <button type="button" class="pca-btn" id="pca-close">✕</button>
      </div>
    </div>
    <div class="pca-body">
      <div id="pca-toast-area"></div>
      <div class="pca-sec">
        <div class="pca-sec-h"><span>Connection Telemetry</span><span id="pca-target-badge">—</span></div>
        <div class="pca-sec-b">
          <div class="pca-kv">
            <div><label>Database</label><span id="pca-kv-db">—</span></div>
            <div><label>Host</label><span id="pca-kv-host">—</span></div>
            <div><label>Collection Docs</label><span id="pca-kv-col-count">—</span></div>
            <div><label>Total Docs</label><span id="pca-kv-total">—</span></div>
          </div>
        </div>
      </div>

      <div class="pca-sec">
        <div class="pca-sec-h"><span>Live Actions</span><span>${escapeHtml(meta.moduleId)}</span></div>
        <div class="pca-sec-b">${buildActionMarkup(meta, slug)}</div>
      </div>

      <div class="pca-sec">
        <div class="pca-sec-h">
          <span>Live Records (${escapeHtml(meta.endpoint)})</span>
          <button type="button" class="pca-btn" id="pca-json-toggle" style="padding:2px 6px;font-size:9px">JSON</button>
        </div>
        <div class="pca-sec-b" id="pca-records-host"><div class="pca-mono">Loading...</div></div>
      </div>
    </div>
  `;
  document.body.appendChild(drawer);

  let lastPayload = null;
  let showJson = false;

  const showToast = (msg, isErr = false) => {
    const area = drawer.querySelector("#pca-toast-area");
    area.innerHTML = `<div class="pca-toast ${isErr ? "err" : ""}">${escapeHtml(msg)}</div>`;
  };

  function renderRecords() {
    const host = drawer.querySelector("#pca-records-host");
    if (!lastPayload) {
      host.innerHTML = `<div class="pca-mono">No data loaded.</div>`;
      return;
    }
    if (showJson) {
      host.innerHTML = `<pre class="pca-pre">${escapeHtml(JSON.stringify(lastPayload, null, 2))}</pre>`;
      return;
    }
    let items = meta.listKey && Array.isArray(lastPayload[meta.listKey])
      ? lastPayload[meta.listKey]
      : (Array.isArray(lastPayload) ? lastPayload : [lastPayload]);
    if (typeof meta.filterFn === "function") {
      items = items.filter(meta.filterFn);
    }

    if (!items.length) {
      host.innerHTML = `<div class="pca-mono">0 documents in this view.</div>`;
      return;
    }

    host.innerHTML = items.slice(0, 20).map((it) => {
      const s = summarizeRecord(it);
      const delBtn = meta.moduleId === "contacts" && it.id
        ? `<button type="button" class="pca-btn danger" data-del-contact="${escapeHtml(it.id)}" style="padding:1px 5px;font-size:9px">Del</button>`
        : "";
      return `
        <div class="pca-row">
          <div class="pca-row-top">
            <strong style="font-size:11.5px;color:#F1F5F9">${escapeHtml(s.title)}</strong>
            <div style="display:flex;gap:4px;align-items:center">
              ${s.badge ? `<span class="pca-badge">${escapeHtml(s.badge)}</span>` : ""}
              ${delBtn}
            </div>
          </div>
          <div class="pca-mono">${escapeHtml(s.id)}${s.sub ? " · " + escapeHtml(s.sub) : ""}</div>
        </div>`;
    }).join("");

    host.querySelectorAll("[data-del-contact]").forEach((btn) => {
      btn.onclick = async () => {
        try {
          await apiFetch(`/api/contacts/${encodeURIComponent(btn.dataset.delContact)}`, { method: "DELETE" });
          showToast(`Deleted contact ${btn.dataset.delContact}`);
          await refreshAll();
        } catch (err) {
          showToast(err.message, true);
        }
      };
    });

    if (meta.moduleId === "settings" && lastPayload) {
      const setVal = (sel, v) => { const el = drawer.querySelector(sel); if (el && v != null) el.value = v; };
      setVal("#pca-set-name", lastPayload.legal_name || lastPayload.agency_name || "");
      setVal("#pca-set-npi", lastPayload.npi || "");
      setVal("#pca-set-med", lastPayload.medicaid_provider_no || "");
      setVal("#pca-set-phone", lastPayload.phone || "");
      setVal("#pca-set-fax", lastPayload.fax || "");
    }
  }

  async function refreshAll() {
    const dot = document.getElementById("pca-dot");
    const label = document.getElementById("pca-dock-label");
    try {
      const status = await apiFetch("/api/system/mongo-status");
      const colCount = status.counts?.[meta.collection] ?? 0;
      dot.className = status.ok ? "pca-dot ok" : "pca-dot err";
      label.textContent = status.ok ? `MONGODB ${status.target.toUpperCase()} · ${colCount} DOCS` : "MONGODB OFFLINE";
      drawer.querySelector("#pca-target-badge").textContent = status.ok ? `${status.target.toUpperCase()} · OK` : "ERROR";
      drawer.querySelector("#pca-kv-db").textContent = status.database || "pca_os";
      drawer.querySelector("#pca-kv-host").textContent = status.host || "—";
      drawer.querySelector("#pca-kv-col-count").textContent = String(colCount);
      drawer.querySelector("#pca-kv-total").textContent = String(status.total_documents ?? 0);
    } catch (err) {
      dot.className = "pca-dot err";
      label.textContent = "API OFFLINE";
      showToast(`MongoDB status unavailable: ${err.message}`, true);
    }

    try {
      lastPayload = await apiFetch(meta.endpoint);
      renderRecords();
    } catch (err) {
      drawer.querySelector("#pca-records-host").innerHTML = `<div class="pca-mono" style="color:#EF4444">${escapeHtml(err.message)}</div>`;
    }
  }

  dock.querySelector("#pca-mongo-toggle").onclick = () => {
    drawer.classList.toggle("open");
    if (drawer.classList.contains("open")) refreshAll();
  };
  drawer.querySelector("#pca-close").onclick = () => drawer.classList.remove("open");
  drawer.querySelector("#pca-refresh").onclick = () => refreshAll();
  drawer.querySelector("#pca-json-toggle").onclick = () => {
    showJson = !showJson;
    drawer.querySelector("#pca-json-toggle").textContent = showJson ? "CARDS" : "JSON";
    renderRecords();
  };

  // Wire form submits & module buttons
  const form = drawer.querySelector("#pca-action-form");
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const body = Object.fromEntries(fd.entries());
      try {
        let res;
        if (meta.moduleId === "referrals" || meta.moduleId === "eligibility") {
          body.weekly_hours = Number(body.weekly_hours || 24);
          res = await apiFetch("/api/referrals", { method: "POST", body: JSON.stringify(body) });
          showToast(`Created referral ${res.id}`);
        } else if (meta.moduleId === "contacts") {
          res = await apiFetch("/api/contacts", { method: "POST", body: JSON.stringify(body) });
          showToast(`Saved contact ${res.id}`);
        } else if (meta.moduleId === "settings") {
          res = await apiFetch("/api/system/settings", { method: "PUT", body: JSON.stringify(body) });
          showToast(`Settings saved to MongoDB (${res.status})`);
        } else if (meta.moduleId === "evv") {
          res = await apiFetch("/api/evv/clock-in", { method: "POST", body: JSON.stringify(body) });
          showToast(`Clocked in shift ${res.shift_id} · ${res.geofence_status}`);
        } else if (meta.moduleId === "ehr") {
          res = await apiFetch("/api/ehr/c-arthur/vitals", {
            method: "POST",
            body: JSON.stringify({
              systolic_bp: Number(body.systolic_bp),
              diastolic_bp: Number(body.diastolic_bp),
              blood_glucose_mg_dl: Number(body.blood_glucose_mg_dl),
            }),
          });
          showToast(`Vitals logged: BP ${res.vitals.bp}`);
        } else if (meta.moduleId === "vault") {
          res = await apiFetch("/api/vault/upload", {
            method: "POST",
            body: JSON.stringify({ client_id: "c-arthur", title: body.title, category: "Clinical Note" }),
          });
          showToast(`Sealed ${res.document_id} (${res.sha256_hash})`);
        } else if (meta.moduleId === "roi-esign") {
          res = await apiFetch("/api/roi-esign/create", {
            method: "POST",
            body: JSON.stringify({ client_id: "c-arthur", recipient_name: body.recipient_name, form_type: body.form_type }),
          });
          showToast(`Magic link dispatched: ${res.magic_url}`);
        } else if (meta.moduleId === "background") {
          res = await apiFetch("/api/background/order-bid", { method: "POST", body: JSON.stringify({ staff_name: body.staff_name }) });
          showToast(`BID F-00180 ${res.status}: ${res.clearance_id}`);
        } else if (meta.moduleId === "hr-security") {
          res = await apiFetch("/api/hr/staff", { method: "POST", body: JSON.stringify(body) });
          showToast(`Onboarded ${res.name} (${res.staff_id})`);
        } else if (meta.moduleId === "licensure") {
          res = await apiFetch("/api/licensure/verify", {
            method: "POST",
            body: JSON.stringify({
              staff_name: body.staff_name,
              license_type: "RN",
              license_number: body.license_number,
              license_state: "WI",
              status: "ACTIVE",
              verified_by: "Patricia Nolan, RN",
            }),
          });
          showToast(`Recorded verification ${res.verification_id}`);
        } else if (meta.moduleId === "email") {
          res = await apiFetch("/api/comms/email/send", {
            method: "POST",
            body: JSON.stringify({ recipient_email: "clinician@froedtert.org", recipient_name: body.recipient_name, subject: "Care Update", body: body.text }),
          });
          showToast(`Email ${res.status}: ${res.id}`);
        } else if (meta.moduleId === "voice") {
          res = await apiFetch("/api/comms/voice/call", {
            method: "POST",
            body: JSON.stringify({ recipient_phone: "(414) 555-7021", recipient_name: body.recipient_name, call_reason: body.text }),
          });
          showToast(`Call ${res.status}: ${res.call_id}`);
        } else if (meta.moduleId === "video") {
          res = await apiFetch("/api/comms/video/room", {
            method: "POST",
            body: JSON.stringify({ client_id: "c-arthur", provider_name: body.recipient_name }),
          });
          showToast(`WebRTC room ready: ${res.room_id}`);
        } else if (meta.moduleId === "messaging") {
          res = await apiFetch("/api/comms/messages/send", {
            method: "POST",
            body: JSON.stringify({ recipient_name: body.recipient_name, message_text: body.text, channel: "sms" }),
          });
          showToast(`SMS ${res.status}: ${res.id}`);
        } else if (meta.moduleId === "fax") {
          const pdfB64 = btoa("%PDF-1.4\n%clinical-dark-dispatch\n");
          res = await apiFetch("/api/comms/fax/send", {
            method: "POST",
            body: JSON.stringify({ recipient_name: body.recipient_name, recipient_fax: "(414) 555-7021", subject: body.text, file_attachment: pdfB64 }),
          });
          showToast(`Fax status: ${res.status} (${res.comm_id})`);
        } else if (meta.moduleId === "nurse-rachel-ai") {
          res = await apiFetch("/api/nurse-rachel/chat", {
            method: "POST",
            body: JSON.stringify({ message: body.message, module_context: slug }),
          });
          showToast(`Nurse Rachel AI status: ${res.status}`);
        } else if (meta.moduleId === "npi-registry") {
          const q = body.query.trim();
          const url = /^\d{10}$/.test(q)
            ? `/api/npi/lookup?npi=${encodeURIComponent(q)}`
            : `/api/npi/search?query=${encodeURIComponent(q)}`;
          res = await apiFetch(url);
          lastPayload = res;
          showJson = true;
          renderRecords();
          showToast(`NPPES query returned`);
          return;
        }
        await refreshAll();
      } catch (err) {
        showToast(err.message, true);
      }
    });
  }

  const bindClick = (sel, fn) => {
    const el = drawer.querySelector(sel);
    if (el) el.onclick = async () => {
      try {
        await fn();
      } catch (err) {
        showToast(err.message, true);
      }
    };
  };

  bindClick("#pca-btn-271", async () => {
    const list = await apiFetch("/api/referrals");
    if (!list.referrals?.length) return showToast("No referrals found", true);
    const r = await apiFetch(`/api/referrals/${list.referrals[0].id}/verify-271`, { method: "POST" });
    showToast(`271 Check (${list.referrals[0].name}): ${r.status}`);
    await refreshAll();
  });
  bindClick("#pca-btn-sandata", async () => {
    const r = await apiFetch("/api/evv/sandata-sync", { method: "POST" });
    showToast(`Sandata sync: ${r.status} (${r.shifts_pending ?? r.shifts_submitted ?? 0} shifts)`);
    await refreshAll();
  });
  bindClick("#pca-btn-new-claim", async () => {
    const r = await apiFetch("/api/billing/claims", { method: "POST", body: JSON.stringify({ client_id: "c-arthur", units: 16, rate: 5.84 }) });
    showToast(`Created claim ${r.claim_number} ($${r.billed_amount})`);
    await refreshAll();
  });
  bindClick("#pca-btn-scrub", async () => {
    const list = await apiFetch("/api/billing/claims");
    if (!list.claims?.length) return showToast("No claims found", true);
    const r = await apiFetch(`/api/billing/claims/${list.claims[0].id}/scrub`, { method: "POST" });
    showToast(`Scrubbed ${list.claims[0].claim_number}: ${r.status}`);
    await refreshAll();
  });
  bindClick("#pca-btn-kpis", async () => {
    const r = await apiFetch("/api/billing/kpis");
    showToast(`Total Billed: $${r.total_billed_amount} · Claims: ${r.total_claims_count}`);
  });
  bindClick("#pca-btn-autofill", async () => {
    const r = await apiFetch("/api/forms/autofill", { method: "POST", body: JSON.stringify({ form_id: "F-11018", client_id: "c-arthur" }) });
    showToast(`Autofilled ${r.form_id} (${r.sha256_seal})`);
    await refreshAll();
  });
  bindClick("#pca-btn-batch-forms", async () => {
    const r = await apiFetch("/api/forms/batch-generate?client_id=c-arthur", { method: "POST" });
    showToast(`Generated ${r.forms_generated_count} forms in MongoDB`);
    await refreshAll();
  });
  bindClick("#pca-btn-pcst", async () => {
    const r = await apiFetch("/api/pcst", { method: "POST", body: JSON.stringify({ client_id: "c-arthur" }) });
    showToast(`Submitted PCST ${r.screen_id}: ${r.total_weekly_hours}h/wk`);
    await refreshAll();
  });
  bindClick("#pca-btn-max", async () => {
    const r = await apiFetch("/api/care-maximizer/calculate", { method: "POST", body: JSON.stringify({ client_id: "c-arthur" }) });
    showToast(`Maximized: ${r.weekly_hours}h/wk · $${r.weekly_reimbursement}/wk`);
  });
  bindClick("#pca-btn-verify-vault", async () => {
    const r = await apiFetch("/api/vault/verify-integrity", { method: "POST" });
    showToast(`Vault ${r.status}: ${r.files_checked} files, ${r.checksum_anomalies} anomalies`);
  });
  bindClick("#pca-btn-oig", async () => {
    const r = await apiFetch("/api/background/sweep-oig-sam", { method: "POST" });
    showToast(`Sweep done: ${r.staff_checked_count} checked · ${r.incomplete_count} incomplete`);
    await refreshAll();
  });
  bindClick("#pca-btn-sweep", async () => {
    const r = await apiFetch("/api/governance/deficiency-sweep", { method: "POST" });
    showToast(`DQA Sweep: ${r.status} (${r.overall_score}%)`);
  });
  bindClick("#pca-btn-binder", async () => {
    const r = await apiFetch("/api/governance/generate-dqa-binder", { method: "POST" });
    showToast(`Binder sealed: ${r.binder_id}`);
    await refreshAll();
  });

  drawer.querySelectorAll("[data-persona]").forEach((btn) => {
    btn.onclick = () => {
      localStorage.setItem("pca_active_persona", btn.dataset.persona);
      showToast(`Active persona switched to ${btn.dataset.persona}`);
    };
  });

  wirePageActions(drawer, meta, refreshAll, showToast);

  // Initial silent ping so bottom-right dock badge shows live MongoDB status immediately
  refreshAll();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
