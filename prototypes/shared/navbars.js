/* Spec-Defined Nav Bars & Per-App SSO / Google OAuth / Sign-In / Create Account (`navbars.js`)
 * Provides:
 *  - Agency Desktop Spec TopNavBar + Modular Left Rail
 *  - Mobile App Spec TopAppBar + Sticky BottomNavBar for RN, PCW, and Client apps
 *  - Per-App SSO / Google OAuth / Sign In / Create Account interactive modal
 *  - Standalone Hero Nav Bar auto-injection so every hero page has its spec Nav Bar */
import { APPS } from "./manifest.js";
import { icon } from "./icons.js";
import { getOSState, updateOSState } from "./os-state.js";

/** Render the Per-App SSO / Google OAuth / Sign In / Create Account Modal */
export function openAppSSOModal(appKey, onSignedIn) {
  const app = APPS[appKey] || APPS.agency;
  const spec = app.ssoSpec;
  const state = getOSState();
  const currentAuth = state.auth[appKey] || spec.defaultUser;

  let host = document.getElementById("nr-sso-modal-backdrop");
  if (!host) {
    host = document.createElement("div");
    host.id = "nr-sso-modal-backdrop";
    host.className = "nr-modal-backdrop";
    document.body.appendChild(host);
  }

  const renderModal = (mode = "signin", statusMsg = "") => {
    const s = getOSState();
    const user = s.auth[appKey] || spec.defaultUser;
    host.innerHTML = `
      <div class="nr-modal-card" role="dialog" aria-modal="true" aria-label="${spec.appTitle}">
        <div class="nr-modal-head">
          <div>
            <div class="row" style="gap:6px">
              <span class="badge-ai">${icon("shield")} ${app.shortTitle} Identity &amp; SSO</span>
              <nord-badge variant="success">HIPAA 45 CFR §164.312(d)</nord-badge>
            </div>
            <h2 style="margin:6px 0 2px;font-size:1.15rem">${spec.appTitle}</h2>
            <p class="muted" style="margin:0;font-size:.78rem">${spec.subtitle}</p>
          </div>
          <nord-button variant="plain" size="s" id="nr-sso-close">✕</nord-button>
        </div>

        <div class="nr-modal-body">
          ${statusMsg ? `<nord-banner variant="success" style="margin-bottom:10px">${statusMsg}</nord-banner>` : ""}

          <!-- Current Active Session Card -->
          <div class="nr-session-pill">
            <div class="row between" style="flex-wrap:wrap;gap:8px">
              <div class="row" style="gap:10px">
                <div class="nr-avatar-circle">${(user.name || "U").slice(0, 2).toUpperCase()}</div>
                <div>
                  <div style="font-weight:600;font-size:.875rem">${user.name}</div>
                  <div class="muted" style="font-size:.75rem">${user.role} · ${user.email}</div>
                  <div class="tnum" style="font-size:.7rem;color:var(--rachel-ai)">${user.credential} · ${user.did}</div>
                </div>
              </div>
              <nord-badge variant="${user.signedIn ? "success" : "warning"}">${user.signedIn ? "Authenticated Session" : "Signed Out"}</nord-badge>
            </div>
          </div>

          <!-- Mode Switcher Tabs: OAuth / Sign In / Create Account -->
          <div class="nr-seg-tabs" style="margin:12px 0">
            <button type="button" class="${mode === "signin" ? "active" : ""}" data-sso-mode="signin">${icon("lock")} SSO &amp; Google OAuth Sign In</button>
            <button type="button" class="${mode === "create" ? "active" : ""}" data-sso-mode="create">${icon("plus")} Create New ${app.shortTitle} Account</button>
          </div>

          ${mode === "signin" ? `
            <div style="display:flex;flex-direction:column;gap:8px">
              ${spec.oauthProviders.map((p) => `
                <button type="button" class="nr-oauth-btn ${p.primary ? "primary" : ""}" data-oauth-id="${p.id}" data-oauth-label="${p.label}">
                  <span>${icon(p.icon || "google")}</span>
                  <span>${p.label}</span>
                  <span class="right tnum" style="font-size:.7rem;opacity:.8">OAuth 2.0 PKCE ↗</span>
                </button>
              `).join("")}
            </div>

            <div class="nr-divider-label"><span>OR SIGN IN WITH CREDENTIALS &amp; TOTP MFA</span></div>

            <form id="nr-signin-form" class="nr-form-grid">
              <div>
                <label class="nr-lbl">Email or Enterprise ID</label>
                <input class="nr-input" name="email" type="email" value="${user.email}" required />
              </div>
              <div>
                <label class="nr-lbl">Password / Passphrase</label>
                <input class="nr-input" name="password" type="password" value="••••••••••••••" required />
              </div>
              <div>
                <label class="nr-lbl">TOTP Authenticator / SMS Code</label>
                <input class="nr-input tnum" name="totp" type="text" value="482 910" required />
              </div>
              <div>
                <label class="nr-lbl">Ed25519 Hardware Keystore</label>
                <input class="nr-input tnum" name="did" type="text" value="${user.did}" readonly />
              </div>
              <div style="grid-column:1 / -1;display:flex;gap:8px;margin-top:4px">
                <nord-button type="submit" variant="primary" expand>${icon("check")}&nbsp;Sign In to ${app.title}</nord-button>
              </div>
            </form>
          ` : `
            <form id="nr-create-form" class="nr-form-grid">
              ${spec.fields.map((f) => `
                <div>
                  <label class="nr-lbl">${f.label}</label>
                  ${f.type === "select" ? `
                    <select class="nr-input" name="${f.name}">
                      ${f.options.map((o) => `<option value="${o}">${o}</option>`).join("")}
                    </select>
                  ` : `
                    <input class="nr-input" name="${f.name}" type="text" placeholder="${f.placeholder || ""}" required />
                  `}
                </div>
              `).join("")}
              <div>
                <label class="nr-lbl">Create HIPAA-Compliant Password</label>
                <input class="nr-input" name="password" type="password" placeholder="Min 12 chars + MFA" required />
              </div>
              <div>
                <label class="nr-lbl">Link Google OAuth Identity</label>
                <select class="nr-input" name="oauthLink">
                  <option value="Google OAuth 2.0 PKCE Linked">Link Google Account (OAuth 2.0 PKCE)</option>
                  <option value="Enterprise SAML 2.0 + Passkey">Link Enterprise SAML + Biometric Passkey</option>
                </select>
              </div>
              <div style="grid-column:1 / -1;margin-top:4px">
                <nord-button type="submit" variant="primary" expand>${icon("spark")}&nbsp;Create Account &amp; Mint Ed25519 DID Key</nord-button>
              </div>
            </form>
          `}
        </div>
      </div>
    `;

    host.querySelector("#nr-sso-close").onclick = () => host.remove();
    host.onclick = (e) => { if (e.target === host) host.remove(); };

    host.querySelectorAll("[data-sso-mode]").forEach((btn) => {
      btn.onclick = () => renderModal(btn.getAttribute("data-sso-mode"));
    });

    host.querySelectorAll("[data-oauth-id]").forEach((btn) => {
      btn.onclick = () => {
        const label = btn.getAttribute("data-oauth-label");
        updateOSState((st) => {
          st.auth[appKey] = {
            ...st.auth[appKey],
            signedIn: true,
            authMethod: label,
            lastLogin: "Just now (OAuth 2.0 PKCE)",
          };
        }, {
          app: app.shortTitle,
          tool: "oauth_pkce_authenticate",
          status: "PERMITTED",
          detail: `Authenticated ${user.name} via ${label} and bound session to ${user.did}.`,
        });
        renderModal("signin", `Verified via ${label}. Cryptographic session bound to ${user.did}.`);
        if (onSignedIn) onSignedIn(getOSState().auth[appKey]);
      };
    });

    const signInForm = host.querySelector("#nr-signin-form");
    if (signInForm) {
      signInForm.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(signInForm);
        const email = fd.get("email");
        updateOSState((st) => {
          st.auth[appKey] = {
            ...st.auth[appKey],
            email: String(email),
            signedIn: true,
            authMethod: "Password + TOTP MFA + Ed25519",
            lastLogin: "Just now",
          };
        }, {
          app: app.shortTitle,
          tool: "mfa_session_signin",
          status: "PERMITTED",
          detail: `Signed in ${email} with TOTP MFA verification.`,
        });
        renderModal("signin", `Authenticated ${email} with TOTP MFA. Session active.`);
        if (onSignedIn) onSignedIn(getOSState().auth[appKey]);
      };
    }

    const createForm = host.querySelector("#nr-create-form");
    if (createForm) {
      createForm.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(createForm);
        const fullName = String(fd.get("fullName") || "New Clinical User");
        const email = String(fd.get("email") || "user@lakeshorehealth.org");
        const role = String(fd.get("role") || fd.get("relationship") || fd.get("region") || spec.defaultUser.role);
        const cred = String(fd.get("licenseOrNpi") || "VERIFIED-ID");
        const newDid = `did:integrity:${appKey}-${Math.random().toString(16).slice(2, 10)}`;

        updateOSState((st) => {
          st.auth[appKey] = {
            name: fullName,
            email,
            role,
            credential: `${cred} · Newly Onboarded`,
            did: newDid,
            authMethod: String(fd.get("oauthLink") || "Google OAuth 2.0"),
            signedIn: true,
            lastLogin: "Account Created Just Now",
          };
        }, {
          app: app.shortTitle,
          tool: "provision_clinical_identity",
          status: "PERMITTED",
          detail: `Created ${app.shortTitle} account for ${fullName} (${role}) and minted ${newDid}.`,
        });
        renderModal("signin", `Created account for ${fullName} and provisioned hardware Ed25519 key ${newDid}!`);
        if (onSignedIn) onSignedIn(getOSState().auth[appKey]);
      };
    }
  };

  renderModal("signin");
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
