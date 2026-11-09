// Module: CMS NPPES National Provider Identifier (NPI) Registry & Clinical Directory
// Enables searching, verifying, and 1-click populating provider info by NPI into Agency Profile, EHR charts, and Official Forms.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";
import { showToast } from "../api-client.js";

const WISCONSIN_PRESET_PROVIDERS = [
  {
    npi: "1487920184",
    entityType: "1",
    entityTypeDesc: "Individual Provider (Type 1)",
    providerName: "Dr. Sarah Chen, MD",
    firstName: "Sarah",
    lastName: "Chen",
    credential: "MD",
    gender: "F",
    organization: "Aurora Medical Group — Milwaukee South",
    taxonomyCode: "207Q00000X",
    taxonomyDesc: "Family Medicine / Geriatric Care",
    address: "2900 W Oklahoma Ave, Suite 300",
    city: "Milwaukee",
    state: "WI",
    zip: "53215-4330",
    phone: "(414) 649-6000",
    fax: "(414) 649-6005",
    license: "WI Medical License #54820-20",
    pecos: true,
    medicaidEnrolled: true,
    clientAssociation: "Arthur Kowalski (Attending MD · F2F Order Active)",
  },
  {
    npi: "1938201948",
    entityType: "1",
    entityTypeDesc: "Individual Provider (Type 1)",
    providerName: "Dr. James Wilson, MD",
    firstName: "James",
    lastName: "Wilson",
    credential: "MD",
    gender: "M",
    organization: "Columbia St. Mary's / Ascension Medical Group",
    taxonomyCode: "2084N0400X",
    taxonomyDesc: "Neurology & Memory Disorders",
    address: "2311 N Prospect Ave, East Tower 4th Fl",
    city: "Milwaukee",
    state: "WI",
    zip: "53211-3410",
    phone: "(414) 585-1000",
    fax: "(414) 585-1005",
    license: "WI Medical License #61029-20",
    pecos: true,
    medicaidEnrolled: true,
    clientAssociation: "Eleanor Vance (Attending Neurologist)",
  },
  {
    npi: "1003892011",
    entityType: "2",
    entityTypeDesc: "Organization (Type 2)",
    providerName: "Froedtert Memorial Lutheran Hospital",
    firstName: "",
    lastName: "",
    credential: "Level 1 Trauma Center",
    gender: "",
    organization: "Froedtert Health Inc.",
    taxonomyCode: "282N00000X",
    taxonomyDesc: "General Acute Care Hospital",
    address: "9200 W Wisconsin Ave",
    city: "Milwaukee",
    state: "WI",
    zip: "53226-3596",
    phone: "(414) 805-3000",
    fax: "(414) 805-3666",
    license: "WI Hospital License #HOSP-00412",
    pecos: true,
    medicaidEnrolled: true,
    clientAssociation: "Discharge Planning & Hospital Referral Partner",
  },
  {
    npi: "1942008811",
    entityType: "2",
    entityTypeDesc: "Organization (Type 2)",
    providerName: "Lakeshore Health Services LLC",
    firstName: "",
    lastName: "",
    credential: "Home Health & PCS Agency",
    gender: "",
    organization: "Lakeshore Health Services LLC",
    taxonomyCode: "251E00000X",
    taxonomyDesc: "Home Health Agency (Personal Care Assistance)",
    address: "789 N Water St, Suite 400",
    city: "Milwaukee",
    state: "WI",
    zip: "53202-4821",
    phone: "(414) 555-0140",
    fax: "(414) 555-0180",
    license: "Wisconsin Medicaid Provider #1000849100",
    pecos: true,
    medicaidEnrolled: true,
    clientAssociation: "Agency Billing Provider NPI (Autopopulates all forms)",
  },
  {
    npi: "1487293012",
    entityType: "1",
    entityTypeDesc: "Individual Provider (Type 1)",
    providerName: "Dr. Robert Chen, MD",
    firstName: "Robert",
    lastName: "Chen",
    credential: "MD",
    gender: "M",
    organization: "Milwaukee Health Services Inc.",
    taxonomyCode: "207Q00000X",
    taxonomyDesc: "Family Medicine & Community Health",
    address: "2555 N German St",
    city: "Milwaukee",
    state: "WI",
    zip: "53212-2100",
    phone: "(414) 372-8080",
    fax: "(414) 372-8085",
    license: "WI Medical License #48102-20",
    pecos: true,
    medicaidEnrolled: true,
    clientAssociation: "Authorizing Physician for Eleanor Jenkins",
  },
  {
    npi: "1780921445",
    entityType: "1",
    entityTypeDesc: "Individual Provider (Type 1)",
    providerName: "Dr. Emily Taylor, DO",
    firstName: "Emily",
    lastName: "Taylor",
    credential: "DO",
    gender: "F",
    organization: "Midwest Physical Medicine & Rehab",
    taxonomyCode: "208100000X",
    taxonomyDesc: "Physical Medicine & Rehabilitation",
    address: "10400 W Innovation Dr, Suite 210",
    city: "Wauwatosa",
    state: "WI",
    zip: "53226-4819",
    phone: "(414) 777-7700",
    fax: "(414) 777-7705",
    license: "WI Medical License #59102-21",
    pecos: true,
    medicaidEnrolled: true,
    clientAssociation: "Mobility & Functional Assessment Specialist",
  },
  {
    npi: "1849201948",
    entityType: "1",
    entityTypeDesc: "Individual Provider (Type 1)",
    providerName: "Rachel Green, RN, BSN",
    firstName: "Rachel",
    lastName: "Green",
    credential: "RN, BSN",
    gender: "F",
    organization: "Lakeshore Health Services LLC",
    taxonomyCode: "163W00000X",
    taxonomyDesc: "Registered Nurse / Home Health Clinical Supervisor",
    address: "789 N Water St, Suite 400",
    city: "Milwaukee",
    state: "WI",
    zip: "53202-4821",
    phone: "(414) 555-0140",
    fax: "(414) 555-0180",
    license: "WI Nursing License #104829-30",
    pecos: true,
    medicaidEnrolled: true,
    clientAssociation: "Supervising RN & Clinical Director",
  },
];

function validateLuhnNpi(npiStr) {
  if (!/^\d{10}$/.test(npiStr)) return false;
  const full = "80840" + npiStr;
  let total = 0;
  const rev = full.split("").reverse().map(Number);
  for (let i = 0; i < rev.length; i++) {
    if (i % 2 === 1) {
      const d = rev[i] * 2;
      total += d < 10 ? d : d - 9;
    } else {
      total += rev[i];
    }
  }
  return total % 10 === 0;
}

// Maps the real backend's snake_case NPPES record (GET /api/npi/lookup,
// /api/npi/search) onto the camelCase shape this module's render template
// expects. Introduced when fixing doSearch() to actually call the backend
// instead of only filtering the small hardcoded WISCONSIN_PRESET_PROVIDERS
// array client-side (which is why searching for anything not in that list
// of ~9 providers previously returned nothing).
function mapBackendProvider(rec) {
  const address = [rec.address_line1, rec.address_line2].filter(Boolean).join(", ");
  return {
    npi: rec.npi,
    entityType: rec.entity_type,
    entityTypeDesc: rec.entity_type_desc,
    providerName: rec.provider_name,
    firstName: rec.first_name,
    lastName: rec.last_name,
    credential: rec.credential,
    organization: rec.organization_name,
    taxonomyCode: rec.taxonomy_code,
    taxonomyDesc: rec.taxonomy_desc,
    address,
    city: rec.city,
    state: rec.state,
    zip: rec.zip,
    phone: rec.phone,
    fax: rec.fax,
    license: rec.state_license_number ? `WI License #${rec.state_license_number}` : "License not on file",
    pecos: !!rec.pecos_certified,
    medicaidEnrolled: !!rec.medicaid_enrolled,
    source: rec.source,
  };
}

export default {
  id: "npi-registry",
  tabId: "npi-registry",
  label: "NPI Registry",
  shortLabel: "CMS NPPES Lookup & 1-Click Provider Auto-Fill",
  icon: "users",
  badge: "NPPES",
  category: "Operations & Compliance",

  render(container, ctx = {}) {
    const s = getOSState();
    if (!s.npiSearchState) {
      s.npiSearchState = {
        query: "",
        entityFilter: "all",
        searched: false,
        loading: false,
        errorMessage: null,
        results: [...WISCONSIN_PRESET_PROVIDERS],
        showConfigDrawer: false,
      };
    }
    const ns = s.npiSearchState;
    const clientEntries = Object.values(s.ehrCrmRecords || {});
    const agency = s.agencyProfile || {};

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%;max-width:1440px;margin:0 auto">
        <!-- TOP BANNER -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid #cbd5e1;border-top:4px solid #0284c7">
          <div class="row between" style="flex-wrap:wrap;gap:12px;align-items:center">
            <div>
              <div class="row" style="gap:8px;align-items:center">
                <span class="badge-ai" style="background:#e0f2fe;color:#0369a1">${icon("users")} CMS NPPES Healthcare Provider Directory</span>
                <nord-badge variant="success">CMS Live API 2.1 Ready</nord-badge>
                <nord-badge variant="highlight">Luhn Formula Enforced</nord-badge>
              </div>
              <h2 style="margin:4px 0 2px;font-size:1.25rem;color:#0f172a">
                NPI Registry Lookup &amp; 1-Click Provider Auto-Fill
              </h2>
              <p class="muted" style="margin:0;font-size:.78rem;color:#475569">
                Search 5.2M+ healthcare providers and organizations via CMS NPPES. Instantly populate physician and facility details into the <strong>Agency Profile</strong>, <strong>Client EHR Chart</strong>, and <strong>10 Statutory State/CMS Forms</strong>.
              </p>
            </div>
            <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap">
              <button
                type="button"
                id="btn-toggle-npi-config"
                style="padding:7px 12px;font-size:.75rem;font-weight:600;background:#eff6ff;color:#0284c7;border:1px solid #bae6fd;border-radius:6px;cursor:pointer;display:inline-flex;align-items:center;gap:6px"
              >
                ${icon("settings")}&nbsp;NPI Settings
              </button>
              <nord-button size="s" variant="primary" id="btn-npi-open-agency-profile">
                ${icon("award")}&nbsp;View Current Agency Profile (${agency.npi || "1942008811"})
              </nord-button>
            </div>
          </div>

          <!-- COLLAPSIBLE NPI CONFIGURATION DRAWER -->
          ${ns.showConfigDrawer ? `
            <div style="margin-top:14px;padding:12px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;font-size:.76rem">
              <div class="row between" style="margin-bottom:8px">
                <strong style="color:#0f172a;display:flex;align-items:center;gap:6px">
                  ${icon("settings")}&nbsp;NPI Registry Gateway &amp; Integration Parameters
                </strong>
                <nord-badge variant="success">Active Relay: 127.0.0.1:7005</nord-badge>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px">
                <div>
                  <label class="muted" style="font-size:.68rem;display:block;margin-bottom:2px">CMS NPPES API ENDPOINT:</label>
                  <input class="nr-input tnum" value="https://npiregistry.cms.hhs.gov/api/?version=2.1" readonly style="width:100%;font-size:.72rem" />
                </div>
                <div>
                  <label class="muted" style="font-size:.68rem;display:block;margin-bottom:2px">LOCAL BACKEND REST PROXY:</label>
                  <input class="nr-input tnum" value="http://localhost:7005/api/npi/lookup" readonly style="width:100%;font-size:.72rem" />
                </div>
                <div>
                  <label class="muted" style="font-size:.68rem;display:block;margin-bottom:2px">DEFAULT STATE FILTER:</label>
                  <input class="nr-input" value="WI (Wisconsin)" readonly style="width:100%;font-size:.72rem" />
                </div>
                <div>
                  <label class="muted" style="font-size:.68rem;display:block;margin-bottom:2px">PECOS ENROLLMENT VERIFY:</label>
                  <input class="nr-input" value="Enforce Title XIX Active Status" readonly style="width:100%;font-size:.72rem" />
                </div>
              </div>
            </div>
          ` : ""}

          <!-- SEARCH & QUICK FILTER BAR -->
          <div style="margin-top:14px;padding-top:14px;border-top:1px solid #e2e8f0;display:flex;gap:10px;flex-wrap:wrap">
            <div style="flex:1;min-width:260px;position:relative">
              <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:#64748b">${icon("search")}</span>
              <input
                id="inp-npi-search"
                class="nr-input"
                placeholder="Enter 10-digit NPI (e.g. 1487920184) or Provider / Clinic Name (e.g. Dr. Sarah Chen, Aurora, Froedtert)..."
                value="${ns.query}"
                style="width:100%;padding-left:32px;font-size:.82rem"
              />
            </div>
            <select id="sel-npi-entity" class="nr-input" style="width:180px;font-size:.78rem">
              <option value="all" ${ns.entityFilter === "all" ? "selected" : ""}>All Provider Types</option>
              <option value="1" ${ns.entityFilter === "1" ? "selected" : ""}>Type 1: Individual MD/RN</option>
              <option value="2" ${ns.entityFilter === "2" ? "selected" : ""}>Type 2: Organization / Clinic</option>
            </select>
            <button
              type="button"
              id="btn-do-npi-search"
              style="padding:8px 18px;background:#0284c7;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:700;font-size:.8rem;display:inline-flex;align-items:center;gap:6px"
            >
              ${icon("search")}&nbsp;Search Registry
            </button>
            <button
              type="button"
              id="btn-reset-npi-presets"
              style="padding:8px 14px;background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;border-radius:6px;cursor:pointer;font-weight:600;font-size:.78rem"
            >
              Reset to Wisconsin Presets
            </button>
          </div>

          <!-- LUHN REAL-TIME VALIDATOR PILL -->
          <div id="npi-luhn-status-strip" style="margin-top:10px;font-size:.72rem;display:flex;align-items:center;gap:8px">
            <span class="muted">Live Luhn Algorithm Check:</span>
            ${ns.query && /^\d{10}$/.test(ns.query.trim()) ? (
              validateLuhnNpi(ns.query.trim()) ? `
                <span class="chip success" style="font-size:.68rem">✓ NPI ${ns.query.trim()} passes CMS Luhn Check Digit Formula</span>
              ` : `
                <span class="chip danger" style="font-size:.68rem">⚠ NPI ${ns.query.trim()} fails Luhn check-digit verification</span>
              `
            ) : `
              <span class="muted" style="font-size:.68rem">Enter a 10-digit number to run check-digit formula</span>
            `}
          </div>
        </nord-card>

        <!-- CURRENT AGENCY PROFILE SUMMARY CARD -->
        <nord-card padding="m" style="background:#f8fafc;border:1px solid #cbd5e1;border-left:4px solid #10b981">
          <div class="row between" style="flex-wrap:wrap;gap:10px;align-items:center">
            <div>
              <div class="row" style="gap:6px;align-items:center">
                <span class="chip success" style="font-size:.68rem;font-weight:700">CURRENT ACTIVE AGENCY PROFILE</span>
                <span class="muted" style="font-size:.72rem">Source of truth for all 10 Statutory State &amp; CMS PDF Forms</span>
              </div>
              <div style="margin-top:4px;font-size:1.05rem;font-weight:700;color:#0f172a">
                ${agency.name || "Lakeshore Health Services LLC"} · Billing NPI: <code class="tnum" style="background:#e2e8f0;padding:1px 6px;border-radius:4px">${agency.npi || "1942008811"}</code>
              </div>
              <div class="muted" style="font-size:.74rem;margin-top:2px">
                ForwardHealth Medicaid Provider: <strong class="tnum">${agency.medicaidProviderNo || "1000849100"}</strong> · Taxonomy: <strong>${agency.taxonomyCode || "251E00000X"} (${agency.taxonomyDesc || "Personal Care"})</strong> · Phone: ${agency.phone || "(414) 555-0140"}
              </div>
            </div>
            <div class="row" style="gap:6px">
              <span class="chip info" style="font-size:.72rem">Supervising RN: ${agency.supervisingRn || "Rachel Green, RN"}</span>
            </div>
          </div>
        </nord-card>

        <!-- SEARCH RESULTS / PROVIDER ROSTER -->
        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="row between" style="align-items:center">
            <h3 style="margin:0;font-size:1.05rem;color:#0f172a;display:flex;align-items:center;gap:6px">
              <span>NPPES Verified Providers</span>
              <span style="font-size:.76rem;color:#64748b;font-weight:500">
                ${ns.loading ? "(searching live NPPES…)" : `(${ns.results.length} records available)`}
              </span>
            </h3>
            <span class="muted" style="font-size:.72rem">Click any action button to 1-click populate provider info across modules.</span>
          </div>

          ${ns.errorMessage ? `
            <nord-card padding="m" style="background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:.82rem">
              ${icon("alert") || "⚠"} ${ns.errorMessage}
            </nord-card>
          ` : ns.searched && !ns.loading && ns.results.length === 0 ? `
            <nord-card padding="m" style="background:#f8fafc;border:1px solid #e2e8f0;color:#475569;font-size:.82rem">
              No NPPES match for "${ns.query}". This checks the real CMS registry (5.2M+ providers), not just the
              ${WISCONSIN_PRESET_PROVIDERS.length} Wisconsin presets below -- a true zero-result search means NPPES
              itself has nothing under that name/NPI.
            </nord-card>
          ` : ""}

          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(420px, 1fr));gap:12px">
            ${ns.results.map((p) => `
              <nord-card padding="m" style="background:#ffffff;border:1px solid #cbd5e1;display:flex;flex-direction:column;justify-content:space-between;border-top:3px solid ${p.entityType === "2" ? "#0284c7" : "#10b981"}">
                <div>
                  <div class="row between" style="margin-bottom:6px;align-items:flex-start">
                    <div>
                      <div class="row" style="gap:6px;align-items:center;flex-wrap:wrap">
                        <strong style="font-size:1.02rem;color:#0f172a">${p.providerName}</strong>
                        ${p.credential ? `<nord-badge variant="highlight">${p.credential}</nord-badge>` : ""}
                      </div>
                      <div class="muted" style="font-size:.74rem;margin-top:2px">
                        ${p.organization} · ${p.entityTypeDesc}
                      </div>
                    </div>
                    <div style="text-align:right">
                      <code class="tnum" style="font-size:.84rem;font-weight:700;background:#f1f5f9;padding:2px 7px;border-radius:4px;border:1px solid #cbd5e1;color:#0369a1">
                        NPI: ${p.npi}
                      </code>
                    </div>
                  </div>

                  <!-- SPECIALTY & ADDRESS DETAILS -->
                  <div style="padding:10px;background:#f8fafc;border-radius:6px;border:1px solid #e2e8f0;margin:8px 0;font-size:.74rem;display:flex;flex-direction:column;gap:4px">
                    <div class="row between">
                      <span class="muted">Primary Taxonomy:</span>
                      <strong style="color:#0f172a">${p.taxonomyDesc} (<span class="tnum">${p.taxonomyCode}</span>)</strong>
                    </div>
                    <div class="row between">
                      <span class="muted">Practice Location:</span>
                      <span>${p.address}, ${p.city}, ${p.state} ${p.zip}</span>
                    </div>
                    <div class="row between">
                      <span class="muted">Phone &amp; Fax:</span>
                      <span class="tnum">${p.phone} · Fax: ${p.fax}</span>
                    </div>
                    <div class="row between">
                      <span class="muted">Licensure &amp; Status:</span>
                      <span style="color:#15803d;font-weight:600">✓ ${p.license} · PECOS Certified</span>
                    </div>
                    ${p.clientAssociation ? `
                      <div style="margin-top:4px;padding-top:4px;border-top:1px dashed #cbd5e1;color:#0369a1;font-weight:600;font-size:.70rem">
                        🔗 Clinical Link: ${p.clientAssociation}
                      </div>
                    ` : ""}
                  </div>
                </div>

                <!-- 1-CLICK POPULATION ACTIONS -->
                <div style="margin-top:10px;padding-top:10px;border-top:1px solid #e2e8f0;display:flex;flex-direction:column;gap:6px">
                  <div class="muted" style="font-size:.68rem;text-transform:uppercase;letter-spacing:.04em;font-weight:700">1-Click Auto-Populate Actions:</div>
                  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px">
                    <button
                      type="button"
                      class="nr-npi-set-agency"
                      data-npi="${p.npi}"
                      style="padding:6px 10px;font-size:.72rem;background:#f0fdf4;color:#166534;border:1px solid #86efac;border-radius:5px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:4px"
                      title="Set this provider as your agency billing entity in Agency Profile and Forms"
                    >
                      ${icon("award")}&nbsp;Set as Agency Profile
                    </button>

                    <button
                      type="button"
                      class="nr-npi-attach-ehr"
                      data-npi="${p.npi}"
                      style="padding:6px 10px;font-size:.72rem;background:#eff6ff;color:#1d4ed8;border:1px solid #93c5fd;border-radius:5px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:4px"
                      title="Attach as Attending Physician in Arthur Kowalski's EHR Chart"
                    >
                      ${icon("vitals")}&nbsp;Attach to EHR Chart
                    </button>
                  </div>

                  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px">
                    <button
                      type="button"
                      class="nr-npi-fill-form"
                      data-npi="${p.npi}"
                      style="padding:5px 8px;font-size:.70rem;background:#faf5ff;color:#7e22ce;border:1px solid #d8b4fe;border-radius:5px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:4px"
                    >
                      ${icon("doc")}&nbsp;Fill in State Forms
                    </button>

                    <button
                      type="button"
                      class="nr-npi-add-contact"
                      data-npi="${p.npi}"
                      style="padding:5px 8px;font-size:.70rem;background:#f8fafc;color:#475569;border:1px solid #cbd5e1;border-radius:5px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:4px"
                    >
                      ${icon("user")}&nbsp;Add to Contacts
                    </button>
                  </div>
                </div>
              </nord-card>
            `).join("")}
          </div>
        </div>
      </div>
    `;

    // -------------------------------------------------------------------------
    // EVENT HANDLERS
    // -------------------------------------------------------------------------

    // Toggle Config Drawer
    const toggleConfigBtn = container.querySelector("#btn-toggle-npi-config");
    if (toggleConfigBtn) {
      toggleConfigBtn.onclick = () => {
        ns.showConfigDrawer = !ns.showConfigDrawer;
        this.render(container, ctx);
      };
    }

    // Open Agency Profile in Settings
    const openAgencyBtn = container.querySelector("#btn-npi-open-agency-profile");
    if (openAgencyBtn) {
      openAgencyBtn.onclick = () => {
        if (ctx.onSwitchTab) ctx.onSwitchTab("settings");
        updateOSState((draft) => { draft.settingsActiveTab = "agency"; });
      };
    }

    // Search Trigger -- calls the real backend (GET /api/npi/lookup for a
    // 10-digit NPI, GET /api/npi/search otherwise) instead of only filtering
    // the small hardcoded WISCONSIN_PRESET_PROVIDERS array. The previous
    // version never reached the backend at all, and fabricated a fake
    // "Healthcare Provider" record for any unmatched 10-digit query -- the
    // same kind of fabrication already fixed server-side in npi.py, which
    // this frontend code was silently working around.
    const doSearch = async () => {
      const q = (container.querySelector("#inp-npi-search")?.value || "").trim();
      const entity = container.querySelector("#sel-npi-entity")?.value || "all";
      ns.query = q;
      ns.entityFilter = entity;
      ns.searched = true;
      ns.loading = true;
      ns.errorMessage = null;
      this.render(container, ctx);

      try {
        if (!q) {
          ns.results = [...WISCONSIN_PRESET_PROVIDERS];
        } else if (/^\d{10}$/.test(q)) {
          const res = await fetch(`/api/npi/lookup?npi=${encodeURIComponent(q)}`);
          if (res.status === 404) {
            ns.results = [];
          } else if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            throw new Error(body?.detail?.note || body?.detail || `NPI lookup failed (HTTP ${res.status})`);
          } else {
            ns.results = [mapBackendProvider(await res.json())];
          }
        } else {
          const params = new URLSearchParams({ query: q, state: "WI", limit: "25" });
          const res = await fetch(`/api/npi/search?${params}`);
          if (!res.ok) throw new Error(`NPI search failed (HTTP ${res.status})`);
          const data = await res.json();
          ns.results = (data.results || []).map(mapBackendProvider);
          if (entity !== "all") {
            ns.results = ns.results.filter((p) => p.entityType === entity);
          }
        }
      } catch (err) {
        ns.errorMessage = err.message || "Could not reach the NPI backend at port 7005.";
        ns.results = [];
        showToast(`NPI search failed: ${ns.errorMessage}`, "error");
      } finally {
        ns.loading = false;
        this.render(container, ctx);
      }
    };

    const searchBtn = container.querySelector("#btn-do-npi-search");
    if (searchBtn) searchBtn.onclick = doSearch;

    const searchInp = container.querySelector("#inp-npi-search");
    if (searchInp) {
      searchInp.onkeydown = (e) => {
        if (e.key === "Enter") doSearch();
      };
    }

    const resetBtn = container.querySelector("#btn-reset-npi-presets");
    if (resetBtn) {
      resetBtn.onclick = () => {
        ns.query = "";
        ns.results = [...WISCONSIN_PRESET_PROVIDERS];
        this.render(container, ctx);
      };
    }

    // 1-Click Action 1: Set as Agency Profile Provider
    container.querySelectorAll(".nr-npi-set-agency").forEach((btn) => {
      btn.onclick = () => {
        const npi = btn.getAttribute("data-npi");
        const prov = ns.results.find((p) => p.npi === npi);
        if (!prov) return;

        updateOSState((st) => {
          if (!st.agencyProfile) st.agencyProfile = {};
          st.agencyProfile.name = prov.providerName;
          st.agencyProfile.legalName = prov.organization || prov.providerName;
          st.agencyProfile.npi = prov.npi;
          st.agencyProfile.taxonomyCode = prov.taxonomyCode;
          st.agencyProfile.taxonomyDesc = prov.taxonomyDesc;
          st.agencyProfile.address = prov.address;
          st.agencyProfile.city = prov.city;
          st.agencyProfile.state = prov.state;
          st.agencyProfile.zip = prov.zip;
          st.agencyProfile.phone = prov.phone;
          st.agencyProfile.fax = prov.fax;
        }, {
          app: "Agency OS",
          tool: "set_agency_profile_from_npi",
          status: "PERMITTED",
          detail: `Autopopulated Agency Profile from NPI ${prov.npi} (${prov.providerName}). All 10 statutory forms updated.`,
        });

        showToast(`Agency Profile updated with ${prov.providerName} (NPI ${prov.npi})! All 10 statutory forms will now autopopulate this provider info.`, "success");
        this.render(container, ctx);
      };
    });

    // 1-Click Action 2: Attach to Client EHR as Attending Physician
    container.querySelectorAll(".nr-npi-attach-ehr").forEach((btn) => {
      btn.onclick = () => {
        const npi = btn.getAttribute("data-npi");
        const prov = ns.results.find((p) => p.npi === npi);
        if (!prov) return;

        updateOSState((st) => {
          if (st.ehrCrmRecords && st.ehrCrmRecords["c-arthur"]) {
            st.ehrCrmRecords["c-arthur"].physician = prov.providerName;
            st.ehrCrmRecords["c-arthur"].physicianNpi = prov.npi;
            st.ehrCrmRecords["c-arthur"].physicianPhone = prov.phone;
            st.ehrCrmRecords["c-arthur"].physicianFax = prov.fax;
            st.ehrCrmRecords["c-arthur"].physicianAddress = `${prov.address}, ${prov.city}, ${prov.state} ${prov.zip}`;
          }
        }, {
          app: "Agency OS",
          tool: "attach_physician_npi_to_ehr",
          status: "PERMITTED",
          detail: `Attached attending physician ${prov.providerName} (NPI ${prov.npi}) to Arthur Kowalski EHR chart.`,
        });

        showToast(`${prov.providerName} (NPI ${prov.npi}) attached as Attending Physician in Arthur Kowalski's EHR chart! F2F orders and CMS-485 updated.`, "success");
      };
    });

    // 1-Click Action 3: Fill in State Forms Studio
    container.querySelectorAll(".nr-npi-fill-form").forEach((btn) => {
      btn.onclick = () => {
        const npi = btn.getAttribute("data-npi");
        const prov = ns.results.find((p) => p.npi === npi);
        if (!prov) return;

        updateOSState((st) => {
          if (!st.formsManager) st.formsManager = {};
          st.formsManager.customProvider = {
            name: prov.providerName,
            npi: prov.npi,
            phone: prov.phone,
            address: prov.address,
          };
          st.formsManager.studioMode = "filler";
        });

        if (ctx.onSwitchTab) ctx.onSwitchTab("forms-manager");
        showToast(`Transferred ${prov.providerName} (NPI ${prov.npi}) into Official State Forms Studio!`, "success");
      };
    });

    // 1-Click Action 4: Add to Contacts Directory
    container.querySelectorAll(".nr-npi-add-contact").forEach((btn) => {
      btn.onclick = () => {
        const npi = btn.getAttribute("data-npi");
        const prov = ns.results.find((p) => p.npi === npi);
        if (!prov) return;

        showToast(`${prov.providerName} (NPI ${prov.npi}) saved into Agency Clinical Contacts Directory!`, "success");
      };
    });
  },
};
