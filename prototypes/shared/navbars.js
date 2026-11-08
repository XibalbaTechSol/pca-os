/* Spec-Defined Nav Bars & Per-App SSO / Google OAuth / Sign-In / Create Account (`navbars.js`)
 * Provides:
 *  - Agency Desktop Spec TopNavBar + Modular Left Rail
 *  - Mobile App Spec TopAppBar + Sticky BottomNavBar for RN, PCW, and Client apps
 *  - Per-App SSO / Google OAuth / Sign In / Create Account interactive modal
 *  - Standalone Hero Nav Bar auto-injection so every hero page has its spec Nav Bar */
import { APPS } from "./manifest.js";
import { icon } from "./icons.js";
import { getOSState, updateOSState } from "./os-state.js";

export const GOOGLE_G_SVG = `<svg width="20" height="20" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>`;

export const PCA_DEMO_PERSONAS = [
  {
    id: "agency-rn",
    appKey: "agency",
    name: "Patricia Nolan, RN, BSN",
    email: "pnolan@lakeshorehealth.org",
    role: "Supervising RN Case Manager",
    portal: "Agency Desktop OS (:7001)",
    credential: "WI RN #94812 · NPI 1841290441",
    did: "did:integrity:68fed1331613937555a59398223e8e87520a87dd",
    initials: "PN",
    bg: "#5e81ac",
    badgeText: "Clinical Lead"
  },
  {
    id: "pcw-leon",
    appKey: "pcw",
    name: "Leon Portis",
    email: "leon.portis.care@gmail.com",
    role: "Certified Personal Care Worker (PCW)",
    portal: "PCW Field & Job Portal (:7003)",
    credential: "WI PCW #5502 · Background Checked",
    did: "did:integrity:pcw-leon-portis-771",
    initials: "LP",
    bg: "#a3be8c",
    badgeText: "8-Min EVV"
  },
  {
    id: "client-arthur",
    appKey: "client",
    name: "Arthur Kowalski",
    email: "arthur.kowalski.fam@gmail.com",
    role: "Client & Family Representative",
    portal: "Client & Family Care Portal (:7004)",
    credential: "MID #4490112940 · CMS-485 Signer",
    did: "did:integrity:client-arthur-kowalski-940",
    initials: "AK",
    bg: "#ebcb8b",
    badgeText: "Client Rep"
  },
  {
    id: "billing-admin",
    appKey: "agency",
    name: "Rachel Admin",
    email: "billing@lakeshorehealth.org",
    role: "Title XIX Billing & Claims Specialist",
    portal: "Agency Desktop OS (:7001)",
    credential: "837P / 999 MMIS Clearinghouse Lead",
    did: "did:integrity:billing-admin-44910",
    initials: "RA",
    bg: "#4c566a",
    badgeText: "EDI Biller"
  }
];

/** Render the Per-App SSO / Google OAuth Modal (Reimagined for PWA & Desktop) */
export function openAppSSOModal(appKey, onSignedIn) {
  const app = APPS[appKey] || APPS.agency;
  const spec = app.ssoSpec || APPS.agency.ssoSpec;
  const state = getOSState();
  const currentAuth = state.auth[appKey] || spec.defaultUser;

  let host = document.getElementById("nr-sso-modal-backdrop");
  if (!host) {
    host = document.createElement("div");
    host.id = "nr-sso-modal-backdrop";
    host.className = "nr-modal-backdrop";
    document.body.appendChild(host);
  }

  const performSignIn = (persona, label = "Google Workspace OAuth 2.0 PKCE") => {
    const cardEl = host.querySelector(".nr-modal-card");
    if (cardEl) {
      cardEl.innerHTML = `
        <div class="nr-sheet-handle"></div>
        <div style="padding:32px 24px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:14px">
          <div style="width:40px;height:40px;border-radius:50%;border:3px solid var(--nord4,#d8dee9);border-top-color:var(--nord10,#5e81ac);animation:nrSpin 0.7s linear infinite"></div>
          <div>
            <div style="font-weight:600;font-size:.95rem;color:var(--nord0,#2e3440)">Signing in with accounts.google.com...</div>
            <div style="font-size:.76rem;color:var(--nord3,#4c566a);margin-top:4px">Authorizing Title XIX BAA Session for <strong>${persona.name}</strong></div>
          </div>
          <span style="font-size:.7rem;padding:3px 8px;border-radius:99px;background:rgba(163,190,140,0.2);color:#3b6928;font-weight:600">✓ HIPAA 45 CFR §164.312(d)</span>
        </div>
      `;
    }

    setTimeout(() => {
      updateOSState((st) => {
        st.auth[appKey] = {
          name: persona.name,
          email: persona.email,
          role: persona.role,
          credential: persona.credential,
          did: persona.did,
          signedIn: true,
          authMethod: label,
          lastLogin: "Just now (Google OAuth 2.0 PKCE)",
        };
      }, {
        app: app.shortTitle,
        tool: "oauth_pkce_authenticate",
        status: "PERMITTED",
        detail: `Authenticated ${persona.name} via ${label} and bound session to ${persona.did}.`,
      });

      host.remove();
      if (onSignedIn) onSignedIn(getOSState().auth[appKey]);
    }, 280);
  };

  const renderModal = () => {
    const s = getOSState();
    const user = s.auth[appKey] || spec.defaultUser;
    const firstName = (user.name || "User").split(" ")[0];

    host.innerHTML = `
      <div class="nr-modal-card" role="dialog" aria-modal="true" aria-label="Sign in with Google">
        <!-- PWA Top Swipe / Pull Handle -->
        <div class="nr-sheet-handle"></div>

        <div class="nr-modal-head">
          <div style="display:flex;align-items:center;gap:10px">
            <div style="width:34px;height:34px;border-radius:8px;background:#f8fafd;border:1px solid #e5e9f0;display:grid;place-items:center;flex-shrink:0">
              ${GOOGLE_G_SVG}
            </div>
            <div>
              <h2 style="margin:0;font-size:1.05rem;font-weight:600;letter-spacing:-0.01em;color:var(--nord0,#2e3440)">Sign in with Google</h2>
              <p style="margin:2px 0 0;font-size:.74rem;color:var(--nord3,#4c566a)">Continue to <strong>Nurse Rachel PCA</strong></p>
            </div>
          </div>
          <nord-button variant="plain" size="s" id="nr-sso-close" title="Close" style="cursor:pointer">✕</nord-button>
        </div>

        <div class="nr-modal-body">
          <!-- Context Pill -->
          <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border-radius:8px;background:rgba(94,129,172,0.08);border:1px solid rgba(94,129,172,0.2);font-size:.72rem">
            <div style="display:flex;align-items:center;gap:6px;color:var(--nord10,#5e81ac);font-weight:600">
              <span style="width:7px;height:7px;border-radius:50%;background:var(--nord14,#a3be8c)"></span>
              Wisconsin Title XIX &amp; Alt-EVV Portal
            </div>
            <span class="tnum" style="color:var(--nord3,#4c566a);font-size:.68rem">WI-PCA-44910</span>
          </div>

          <!-- Primary 1-Tap Google Button -->
          <button type="button" class="nr-google-primary-btn" id="nr-google-primary">
            ${GOOGLE_G_SVG}
            <span>Continue as <strong>${firstName}</strong></span>
          </button>

          <!-- Divider -->
          <div class="nr-divider-label">Or choose a Wisconsin PCA demo role</div>

          <!-- Quick Persona Switcher List -->
          <div style="display:flex;flex-direction:column;gap:6px">
            ${PCA_DEMO_PERSONAS.map((p) => {
              const isActive = (user.email === p.email) || (user.name === p.name);
              return `
                <button type="button" class="nr-persona-card ${isActive ? 'active-persona' : ''}" data-persona-id="${p.id}">
                  <div class="nr-persona-avatar" style="background:${p.bg}">${p.initials}</div>
                  <div class="nr-persona-info">
                    <div class="nr-persona-name">${p.name}</div>
                    <div class="nr-persona-email">${p.email}</div>
                    <div class="nr-persona-role">${p.role}</div>
                  </div>
                  <div style="display:flex;flex-direction:column;align-items:flex-end;gap:2px">
                    <span style="font-size:.65rem;padding:2px 7px;border-radius:99px;background:${isActive ? 'var(--nord8,#88c0d0)' : 'rgba(76,86,106,0.15)'};color:${isActive ? '#ffffff' : 'var(--nord0,#2e3440)'};font-weight:600">
                      ${isActive ? 'Active' : p.badgeText}
                    </span>
                    <span style="font-size:.62rem;color:var(--nord3,#4c566a)">1-Tap Sign In</span>
                  </div>
                </button>
              `;
            }).join("")}
          </div>

          <!-- Custom Email Input Accordion -->
          <details style="border-top:1px solid var(--nord5,#e5e9f0);padding-top:10px;margin-top:2px">
            <summary style="font-size:.74rem;color:var(--nord10,#5e81ac);font-weight:600;cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between">
              <span>Use another Google account</span>
              <span style="font-size:.7rem">▾</span>
            </summary>
            <form id="nr-custom-google-form" style="display:flex;gap:6px;margin-top:8px">
              <input type="email" id="nr-custom-email" placeholder="name@agencydomain.org" required style="flex:1;padding:8px 10px;border-radius:8px;border:1px solid var(--nord4,#d8dee9);font-size:.78rem;outline:none" />
              <button type="submit" style="padding:8px 12px;border-radius:8px;border:0;background:var(--nord10,#5e81ac);color:#ffffff;font-size:.76rem;font-weight:600;cursor:pointer">Sign In</button>
            </form>
          </details>

          <!-- Security Footnote -->
          <div style="margin-top:4px;font-size:.68rem;color:var(--nord3,#4c566a);line-height:1.35;text-align:center">
            Protected by Ed25519 Keystore &amp; HIPAA 45 CFR §164.312(d). Google will securely share your email and verified identity with Nurse Rachel.
          </div>
        </div>
      </div>
    `;

    // Wire dismiss
    const closeBtn = host.querySelector("#nr-sso-close");
    if (closeBtn) closeBtn.onclick = () => host.remove();
    host.onclick = (e) => { if (e.target === host) host.remove(); };

    // Wire Primary 1-Tap Button
    const primaryBtn = host.querySelector("#nr-google-primary");
    if (primaryBtn) {
      primaryBtn.onclick = () => performSignIn(user);
    }

    // Wire Persona Cards
    host.querySelectorAll("[data-persona-id]").forEach((btn) => {
      btn.onclick = () => {
        const id = btn.getAttribute("data-persona-id");
        const found = PCA_DEMO_PERSONAS.find((p) => p.id === id);
        if (found) performSignIn(found);
      };
    });

    // Wire Custom Form
    const customForm = host.querySelector("#nr-custom-google-form");
    if (customForm) {
      customForm.onsubmit = (e) => {
        e.preventDefault();
        const email = host.querySelector("#nr-custom-email").value.trim();
        if (email) {
          const customPersona = {
            name: email.split("@")[0].replace(/\./g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
            email,
            role: "Wisconsin PCA Staff Specialist",
            credential: "WI-PCA-STAFF · Verified Google SSO",
            did: `did:integrity:custom-${Math.random().toString(16).slice(2, 10)}`,
          };
          performSignIn(customPersona, "Google Workspace Custom SSO");
        }
      };
    }
  };

  renderModal();
}

/** Inject Spec-Defined Nav Bar into standalone Nord hero screens when opened directly (never inside iframes) */
export function mountStandaloneHeroNav() {
  // Only mount if not opted out and if inside a /heroes/ page
  if (!location.pathname.includes("/heroes/")) return;
  // CRITICAL: If embedded inside an iframe (e.g. inside the Desktop OS or Mobile apps),
  // NEVER inject standalone nav bars to prevent double nav bars!
  if (window.self !== window.top) return;
  if (document.querySelector(".nr-hero-spec-navbar")) return;

  const file = location.pathname.split("/").pop() || "";
  const appKey = file.startsWith("rn-")
    ? "rn"
    : file.startsWith("pcw-")
    ? "pcw"
    : file.startsWith("client-")
    ? "client"
    : "agency";

  const app = APPS[appKey];
  const spec = app.navBarSpec;
  const state = getOSState();
  const user = state.auth[appKey] || app.ssoSpec.defaultUser;

  // Map hero filename to its owning tab
  const matchedScreen = app.screens.find((s) => s.hero && `${s.hero}.html` === file);
  const activeTabId = matchedScreen ? matchedScreen.tab : spec.tabs[0].id;
  const isMobileApp = spec.type === "mobile-top-and-bottom";

  // Top Spec NavBar: For desktop apps, includes the tab strip.
  // For mobile apps, only shows a clean app bar (NO duplicate top tabs, eliminating double nav bars!).
  const top = document.createElement("header");
  top.className = "nr-hero-spec-navbar";
  top.innerHTML = `
    <div class="nr-spec-top-inner">
      <div class="row" style="gap:8px">
        <span class="badge-ai">${icon(app.icon)} ${app.shortTitle}</span>
        <strong style="font-size:.82rem">${spec.brandTitle}</strong>
        <span class="muted" style="font-size:.72rem;display:none" id="nr-hero-sub">${spec.brandSub}</span>
      </div>
      ${!isMobileApp ? `
        <nav class="nr-spec-top-tabs" aria-label="${app.title} Navigation">
          ${spec.tabs.map((t) => {
            const firstScreenIdx = app.screens.findIndex((s) => s.tab === t.id);
            const targetIdx = firstScreenIdx >= 0 ? firstScreenIdx : 0;
            return `<a href="../app.html?app=${appKey}&tab=${t.id}&screen=${targetIdx}" target="_top" class="nr-spec-tab ${t.id === activeTabId ? "active" : ""}">
              ${icon(t.icon)}<span>${t.shortLabel}</span>
            </a>`;
          }).join("")}
        </nav>
      ` : ""}
      <div class="row" style="gap:6px">
        <button type="button" class="nr-sso-trigger-pill" id="nr-hero-sso-btn" title="SSO / Google OAuth / Sign In">
          ${icon("google")} <span>${user.name.split(",")[0]}</span>
        </button>
      </div>
    </div>
  `;
  document.body.prepend(top);
  top.querySelector("#nr-hero-sso-btn").onclick = () => openAppSSOModal(appKey, () => location.reload());

  // For Mobile Apps (rn, pcw, client), mount ONLY the Spec-Defined Sticky BottomNavBar (single nav bar system)
  if (isMobileApp) {
    document.body.style.paddingBottom = "68px";
    const bot = document.createElement("nav");
    bot.className = "nr-mobile-bottom-navbar";
    bot.setAttribute("aria-label", `${app.title} Bottom Navigation Bar`);
    bot.innerHTML = spec.tabs.map((t) => {
      const firstScreenIdx = app.screens.findIndex((s) => s.tab === t.id);
      const targetIdx = firstScreenIdx >= 0 ? firstScreenIdx : 0;
      return `
        <a href="../app.html?app=${appKey}&tab=${t.id}&screen=${targetIdx}" target="_top" class="nr-mob-nav-item ${t.id === activeTabId ? "active" : ""}">
          <span class="nr-mob-icon">${icon(t.icon)}</span>
          <span class="nr-mob-lbl">${t.shortLabel}</span>
        </a>
      `;
    }).join("");
    document.body.appendChild(bot);
  }
}
