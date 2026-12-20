// Module: Contacts Directory & Clinical Rolodex
// Provides centralized directory of Clients, Caregivers/PCWs, Ordering Physicians, and County Case Workers with labels, linking, and add-contact workflow.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";
import { apiClient, showToast } from "../api-client.js";

let _contactsHydrated = false;
let _contactsSource = "local";

function mapApiContact(c) {
  const catMap = {
    Physician: "Physicians",
    Payer: "County & Payers",
    Regulatory: "County & Payers",
    Hospital: "Physicians",
    Caregiver: "Caregivers",
    Client: "Clients",
  };
  const cat = catMap[c.category] || c.category || "County & Payers";
  return {
    id: c.id,
    name: c.name || "Unknown Contact",
    category: cat,
    role: c.role || c.organization || c.category || "Directory Contact",
    medicaidId: c.organization || c.id || "",
    phone: c.phone || "",
    email: c.email || "",
    fax: c.fax || "",
    address: c.address || "",
    primaryCare: c.organization || "MongoDB Atlas Directory",
    assignedWorker: c.notes || "Synced from Atlas",
    status: "Atlas Synced",
    statusVariant: "success",
    labels: [cat, c.organization || "MongoDB Atlas"].filter(Boolean),
    linkedContactIds: [],
    _fromApi: true,
  };
}

const DEFAULT_CONTACTS = [
  {
    id: "cnt-01",
    name: "Arthur Kowalski",
    category: "Clients",
    role: "Medicaid Title XIX Client",
    medicaidId: "4490112940",
    phone: "+1-414-555-0192",
    email: "arthur.kowalski@familyportal.org",
    fax: "+1-414-555-0193",
    address: "2418 N 48th St, Milwaukee, WI 53210",
    primaryCare: "Dr. Sarah Chen, MD (Aurora)",
    assignedWorker: "Dana Whitfield, PCW",
    status: "Active (40 hrs/wk)",
    statusVariant: "success",
    labels: ["VIP Client", "Medicaid Title XIX", "30-Day F2F Due", "T1019 Personal Care", "EVV Verified", "Fall Risk"],
    linkedContactIds: ["cnt-04", "cnt-06", "cnt-08"],
  },
  {
    id: "cnt-02",
    name: "Eleanor Vance",
    category: "Clients",
    role: "Medicaid Title XIX Client",
    medicaidId: "4490118832",
    phone: "+1-414-555-0177",
    email: "eleanor.vance@familyportal.org",
    fax: "+1-414-555-0178",
    address: "1822 W Wells St, Apt 4B, Milwaukee, WI 53233",
    primaryCare: "Dr. Robert Taylor, MD (Froedtert)",
    assignedWorker: "Leon Portis, PCW",
    status: "Active (32 hrs/wk)",
    statusVariant: "success",
    labels: ["Medicaid Title XIX", "CMS-485 Signed", "Fall Risk", "EVV Verified"],
    linkedContactIds: ["cnt-05", "cnt-07", "cnt-08"],
  },
  {
    id: "cnt-03",
    name: "Clara Johnson",
    category: "Clients",
    role: "Prospective Client (Intake)",
    medicaidId: "4490123301",
    phone: "+1-414-555-0134",
    email: "clara.j@familyportal.org",
    fax: "",
    address: "3104 S 13th St, Milwaukee, WI 53215",
    primaryCare: "St. Luke's Health Center",
    assignedWorker: "Intake / RN Scribe",
    status: "Intake Clear (271 OK)",
    statusVariant: "highlight",
    labels: ["Intake Pipeline", "271 Verified", "Prior Auth Pending", "ADRC Referral"],
    linkedContactIds: ["cnt-08"],
  },
  {
    id: "cnt-04",
    name: "Dana Whitfield, PCW",
    category: "Caregivers",
    role: "Personal Care Worker (Lead)",
    medicaidId: "WI-CNA-88120",
    phone: "+1-414-555-0148",
    email: "dana.w@lakeshorehealth.com",
    fax: "",
    address: "Milwaukee Metro South",
    primaryCare: "Supervisor: Rachel Green, RN",
    assignedWorker: "Client: Arthur Kowalski",
    status: "On Shift (EVV 64 ft)",
    statusVariant: "success",
    labels: ["Lead PCW", "DOJ Cleared", "CPR/First Aid Certified", "64ft Geofence Enforced", "Overtime Cap: 40h"],
    linkedContactIds: ["cnt-01"],
  },
  {
    id: "cnt-05",
    name: "Leon Portis, PCW",
    category: "Caregivers",
    role: "Personal Care Worker",
    medicaidId: "WI-CNA-77401",
    phone: "+1-414-555-0162",
    email: "leon.p@lakeshorehealth.com",
    fax: "",
    address: "Milwaukee Metro Central",
    primaryCare: "Supervisor: Rachel Green, RN",
    assignedWorker: "Client: Eleanor Vance",
    status: "On Shift (EVV Verified)",
    statusVariant: "success",
    labels: ["Certified CNA", "DOJ Cleared", "EVV Verified", "Bilingual (ES/EN)"],
    linkedContactIds: ["cnt-02"],
  },
  {
    id: "cnt-06",
    name: "Dr. Sarah Chen, MD",
    category: "Physicians",
    role: "Ordering Physician (Internal Medicine)",
    medicaidId: "NPI: 1841399201",
    phone: "+1-414-649-6000",
    email: "dr.chen@aurora.org",
    fax: "+1-414-649-6001",
    address: "Aurora St. Luke's Medical Center, Milwaukee, WI",
    primaryCare: "Aurora Health Care",
    assignedWorker: "Arthur Kowalski (Care Plan Signed)",
    status: "Active 30-Day F2F",
    statusVariant: "success",
    labels: ["Ordering MD", "F2F Attestation Signed", "Aurora Health Care", "Internal Medicine", "NPI Verified"],
    linkedContactIds: ["cnt-01"],
  },
  {
    id: "cnt-07",
    name: "Dr. Robert Taylor, MD",
    category: "Physicians",
    role: "Attending Geriatric Physician",
    medicaidId: "NPI: 1922481099",
    phone: "+1-414-805-3000",
    email: "rtaylor@froedtert.com",
    fax: "+1-414-805-3666",
    address: "Froedtert Hospital East Clinic, Milwaukee, WI",
    primaryCare: "Froedtert Health",
    assignedWorker: "Eleanor Vance (CMS-485 Signed)",
    status: "Active F2F",
    statusVariant: "success",
    labels: ["Attending Physician", "Froedtert Health", "Geriatric Care", "CMS-485 Cosigner"],
    linkedContactIds: ["cnt-02"],
  },
  {
    id: "cnt-08",
    name: "Marcus Vance",
    category: "County & Payers",
    role: "County ADRC LTC Case Manager",
    medicaidId: "ADRC-MIL-4401",
    phone: "+1-414-289-6880",
    email: "marcus.vance@milwaukee.gov",
    fax: "+1-414-289-6881",
    address: "1220 W Vliet St, Suite 300, Milwaukee, WI 53205",
    primaryCare: "Milwaukee County Aging & Disability",
    assignedWorker: "Caseload: Arthur, Eleanor",
    status: "Redetermination OK",
    statusVariant: "neutral",
    labels: ["ADRC Case Manager", "Milwaukee County", "Annual Redetermination", "Care Coordination"],
    linkedContactIds: ["cnt-01", "cnt-02", "cnt-03"],
  },
  {
    id: "cnt-09",
    name: "ForwardHealth Provider Services",
    category: "County & Payers",
    role: "Title XIX Medicaid Payer Portal",
    medicaidId: "Payer ID: WIXIX",
    phone: "+1-800-947-9627",
    email: "provider.services@forwardhealth.wi.gov",
    fax: "+1-608-221-8815",
    address: "313 Blettner Blvd, Madison, WI 53714",
    primaryCare: "State of Wisconsin DHS",
    assignedWorker: "Trading Partner #44910",
    status: "EDI 837P Connected",
    statusVariant: "success",
    labels: ["Title XIX Medicaid", "EDI 837P / 835", "ForwardHealth Portal", "Payer Partner"],
    linkedContactIds: [],
  },
];

export default {
  id: "contacts",
  tabId: "contacts",
  label: "Contacts Directory",
  shortLabel: "Clinical Rolodex · Labels, Linking & Care Circles",
  icon: "idcard",
  badge: "Directory",
  category: "Scheduling & Intake",
  render(container, ctx = {}) {
    const s = getOSState();
    if (!s.contactsState) {
      s.contactsState = {
        contacts: [...DEFAULT_CONTACTS],
        filterCategory: "All",
        filterLabel: "All",
        searchQuery: "",
        showAddWorkflow: false,
        activeLinkingContactId: null,
      };
    }

    // Hydrate live directory contacts from MongoDB Atlas once per session
    if (!_contactsHydrated) {
      _contactsHydrated = true;
      apiClient.contacts.list().then((rows) => {
        if (Array.isArray(rows) && rows.length) {
          _contactsSource = "MongoDB Atlas";
          updateOSState((draft) => {
            if (!draft.contactsState) {
              draft.contactsState = {
                contacts: [...DEFAULT_CONTACTS],
                filterCategory: "All",
                filterLabel: "All",
                searchQuery: "",
                showAddWorkflow: false,
                activeLinkingContactId: null,
              };
            }
            const existingIds = new Set(draft.contactsState.contacts.map((x) => x.id));
            const existingNames = new Set(draft.contactsState.contacts.map((x) => (x.name || "").toLowerCase()));
            rows.forEach((row) => {
              if (!existingIds.has(row.id) && !existingNames.has((row.name || "").toLowerCase())) {
                draft.contactsState.contacts.push(mapApiContact(row));
              }
            });
          });
          if (container.isConnected) this.render(container, ctx);
        }
      }).catch(() => {});
    }

    const { contacts, filterCategory, filterLabel, searchQuery, showAddWorkflow, activeLinkingContactId } = s.contactsState;

    // Collect all unique labels
    const allLabels = new Set();
    contacts.forEach((c) => {
      (c.labels || []).forEach((lbl) => allLabels.add(lbl));
    });
    const popularLabels = ["All", ...Array.from(allLabels).slice(0, 8)];

    const filtered = contacts.filter((c) => {
      const matchCat = filterCategory === "All" || c.category === filterCategory;
      const matchLabel = !filterLabel || filterLabel === "All" || (c.labels || []).includes(filterLabel);
      const q = (searchQuery || "").toLowerCase();
      const matchQuery =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.medicaidId && c.medicaidId.toLowerCase().includes(q)) ||
        (c.labels && c.labels.some((l) => l.toLowerCase().includes(q)));
      return matchCat && matchLabel && matchQuery;
    });

    const categories = ["All", "Clients", "Caregivers", "Physicians", "County & Payers"];

    // Helper to resolve linked contact objects
    const getLinkedContacts = (contact) => {
      const ids = contact.linkedContactIds || [];
      return ids.map((id) => contacts.find((c) => c.id === id)).filter(Boolean);
    };

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <!-- Top Banner -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#EAECF0)">
          <div class="row between" style="flex-wrap:wrap;gap:10px">
            <div>
              <span class="badge-ai">${icon("idcard")} Master Clinical Contacts &amp; Labeled Care Circles</span>
              <h2 style="margin:4px 0 2px;font-size:1.25rem;color:var(--nord0,#101828)">
                Care Team Directory · ${contacts.length} Linked Clinical Records
              </h2>
              <p class="muted" style="margin:0;font-size:.78rem;color:var(--nord3,#667085)">
                Clinical taxonomy, cross-contact relationship linking (Clients ↔ PCWs ↔ Ordering Physicians ↔ ADRC Case Managers), and instant multi-channel dispatch.
              </p>
            </div>
            <div class="row" style="gap:8px">
              <nord-button variant="primary" size="s" id="btn-open-add-workflow">
                ${icon("plus")}&nbsp;Add Contact Workflow
              </nord-button>
              <nord-badge variant="success">HIPAA BAA Verified</nord-badge>
              <nord-badge variant="${_contactsSource === "MongoDB Atlas" ? "success" : "neutral"}">${_contactsSource}</nord-badge>
            </div>
          </div>
        </nord-card>

        <!-- ADD CONTACT WORKFLOW MODAL / DRAWER -->
        ${
          showAddWorkflow
            ? `
          <nord-card padding="l" style="background:#ffffff;border:2px solid var(--nord10,#1570EF);box-shadow:0 8px 24px rgba(46,52,64,0.12);border-radius:10px" id="add-contact-workflow-panel">
            <div class="row between" style="margin-bottom:14px;border-bottom:1px solid var(--nord4,#EAECF0);padding-bottom:10px">
              <div class="row" style="gap:8px;align-items:center">
                <span class="badge-ai">${icon("plus")} Multi-Step Add Contact Workflow</span>
                <strong style="font-size:1.1rem;color:var(--nord0,#101828)">Register New Care Team Member</strong>
              </div>
              <nord-button size="s" variant="plain" id="btn-close-add-workflow">Cancel</nord-button>
            </div>

            <form id="add-contact-form" style="display:flex;flex-direction:column;gap:14px">
              <!-- Step 1: Category & Role -->
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">
                <div>
                  <label style="font-size:.76rem;font-weight:700;color:var(--nord1,#344054);display:block;margin-bottom:4px">Category *</label>
                  <select id="new-cat" class="nr-input" style="width:100%;padding:7px 10px;border-radius:6px;border:1px solid var(--nord4,#EAECF0);font-size:.78rem">
                    <option value="Clients">Clients</option>
                    <option value="Caregivers" selected>Caregivers (PCW / CNA / RN)</option>
                    <option value="Physicians">Physicians (MD / DO / NP)</option>
                    <option value="County & Payers">County &amp; Payers (ADRC / ForwardHealth)</option>
                  </select>
                </div>
                <div>
                  <label style="font-size:.76rem;font-weight:700;color:var(--nord1,#344054);display:block;margin-bottom:4px">Role / Clinical Title *</label>
                  <input id="new-role" class="nr-input" required placeholder="e.g. Lead PCW / Attending MD / ADRC Case Mgr" style="width:100%;padding:7px 10px;border-radius:6px;border:1px solid var(--nord4,#EAECF0);font-size:.78rem" />
                </div>
              </div>

              <!-- Step 2: Demographics -->
              <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px">
                <div>
                  <label style="font-size:.76rem;font-weight:700;color:var(--nord1,#344054);display:block;margin-bottom:4px">Full Name *</label>
                  <input id="new-name" class="nr-input" required placeholder="First & Last Name" style="width:100%;padding:7px 10px;border-radius:6px;border:1px solid var(--nord4,#EAECF0);font-size:.78rem" />
                </div>
                <div>
                  <label style="font-size:.76rem;font-weight:700;color:var(--nord1,#344054);display:block;margin-bottom:4px">Phone Number *</label>
                  <input id="new-phone" class="nr-input" required placeholder="+1-414-555-0100" style="width:100%;padding:7px 10px;border-radius:6px;border:1px solid var(--nord4,#EAECF0);font-size:.78rem" />
                </div>
                <div>
                  <label style="font-size:.76rem;font-weight:700;color:var(--nord1,#344054);display:block;margin-bottom:4px">Medicaid MID / NPI / Staff ID</label>
                  <input id="new-mid" class="nr-input" placeholder="e.g. 4490129999 or NPI" style="width:100%;padding:7px 10px;border-radius:6px;border:1px solid var(--nord4,#EAECF0);font-size:.78rem" />
                </div>
              </div>

              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">
                <div>
                  <label style="font-size:.76rem;font-weight:700;color:var(--nord1,#344054);display:block;margin-bottom:4px">Email Address</label>
                  <input id="new-email" type="email" class="nr-input" placeholder="name@organization.org" style="width:100%;padding:7px 10px;border-radius:6px;border:1px solid var(--nord4,#EAECF0);font-size:.78rem" />
                </div>
                <div>
                  <label style="font-size:.76rem;font-weight:700;color:var(--nord1,#344054);display:block;margin-bottom:4px">eFax Number (Optional)</label>
                  <input id="new-fax" class="nr-input" placeholder="+1-414-555-0101" style="width:100%;padding:7px 10px;border-radius:6px;border:1px solid var(--nord4,#EAECF0);font-size:.78rem" />
                </div>
              </div>

              <!-- Step 3: Labels & Tags -->
              <div>
                <label style="font-size:.76rem;font-weight:700;color:var(--nord1,#344054);display:block;margin-bottom:4px">Clinical Labels &amp; Badges (Comma-separated)</label>
                <input id="new-labels" class="nr-input" placeholder="e.g. Lead PCW, DOJ Cleared, EVV Verified, Bilingual (ES)" value="DOJ Cleared, EVV Verified" style="width:100%;padding:7px 10px;border-radius:6px;border:1px solid var(--nord4,#EAECF0);font-size:.78rem" />
              </div>

              <!-- Step 4: Link Related Contacts -->
              <div>
                <label style="font-size:.76rem;font-weight:700;color:var(--nord1,#344054);display:block;margin-bottom:4px">Link to Existing Contacts (Care Circle)</label>
                <div style="display:flex;gap:8px;flex-wrap:wrap;max-height:110px;overflow-y:auto;padding:8px;border:1px solid var(--nord4,#EAECF0);border-radius:6px;background:var(--nord6,#F9FAFB)">
                  ${contacts.map((c) => `
                    <label style="display:inline-flex;align-items:center;gap:4px;font-size:.74rem;background:#fff;padding:3px 8px;border-radius:4px;border:1px solid var(--nord5,#EAECF0);cursor:pointer">
                      <input type="checkbox" name="link-contact" value="${c.id}" />
                      <strong>${c.name}</strong> (${c.role.split(" ")[0]})
                    </label>
                  `).join("")}
                </div>
              </div>

              <!-- Submit Buttons -->
              <div class="row" style="gap:8px;justify-content:flex-end;margin-top:8px">
                <nord-button size="m" variant="plain" type="button" id="btn-cancel-workflow">Cancel</nord-button>
                <nord-button size="m" variant="primary" type="submit">
                  ${icon("check")}&nbsp;Create &amp; Link Contact
                </nord-button>
              </div>
            </form>
          </nord-card>
        `
            : ""
        }

        <!-- LINKING MODAL (When user clicks "+ Link" on a specific contact card) -->
        ${
          activeLinkingContactId
            ? `
          <nord-card padding="m" style="background:rgba(94, 129, 172, 0.08);border:2px dashed var(--nord10,#1570EF);border-radius:8px">
            <div class="row between" style="margin-bottom:8px">
              <div>
                <strong style="color:var(--nord10,#1570EF);font-size:.92rem">
                  Link Contact to: ${contacts.find((c) => c.id === activeLinkingContactId)?.name}
                </strong>
                <p class="muted" style="margin:2px 0 0;font-size:.74rem">Select an existing care team member to establish a mutual link.</p>
              </div>
              <nord-button size="s" variant="plain" id="btn-cancel-linking">Done / Close</nord-button>
            </div>
            <div class="row" style="gap:6px;flex-wrap:wrap">
              ${contacts
                .filter((c) => c.id !== activeLinkingContactId && !(contacts.find((x) => x.id === activeLinkingContactId)?.linkedContactIds || []).includes(c.id))
                .map((c) => `
                  <nord-button size="s" data-confirm-link="${c.id}">
                    ${icon("plus")}&nbsp;Link ${c.name} (${c.category})
                  </nord-button>
                `).join("")}
            </div>
          </nord-card>
        `
            : ""
        }

        <!-- Search Bar and Category & Label Filter Strips -->
        <nord-card padding="s" style="background:#ffffff;border:1px solid var(--nord4,#EAECF0)">
          <div style="display:flex;flex-direction:column;gap:10px">
            <div class="row between" style="flex-wrap:wrap;gap:10px">
              <!-- Search input -->
              <div style="flex:1;min-width:260px;position:relative">
                <input id="contacts-search-input" class="nr-input" value="${searchQuery}" placeholder="Search by name, role, phone, NPI, or label (e.g. 'VIP', 'EVV', 'DOJ')..." style="width:100%;font-size:.78rem;padding:7px 10px;border-radius:6px;border:1px solid var(--nord4,#EAECF0);background:#fff" />
              </div>

              <!-- Category Pills -->
              <div class="row" style="gap:6px;flex-wrap:wrap">
                ${categories.map((cat) => `
                  <button type="button" class="nr-cat-pill" data-cat="${cat}" style="padding:5px 12px;border-radius:999px;font-size:.74rem;font-weight:600;border:1px solid ${cat === filterCategory ? "var(--nord10,#1570EF)" : "var(--nord4,#EAECF0)"};background:${cat === filterCategory ? "var(--nord10,#1570EF)" : "#ffffff"};color:${cat === filterCategory ? "#ffffff" : "var(--nord0,#101828)"};cursor:pointer;transition:all 0.15s">
                    ${cat} (${cat === "All" ? contacts.length : contacts.filter((c) => c.category === cat).length})
                  </button>
                `).join("")}
              </div>
            </div>

            <!-- Labels Filter Strip -->
            <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center;padding-top:6px;border-top:1px dashed var(--nord4,#EAECF0)">
              <span style="font-size:.7rem;font-weight:700;color:var(--nord3,#667085);text-transform:uppercase;letter-spacing:.04em">Filter by Label:</span>
              ${popularLabels.map((lbl) => `
                <button type="button" class="nr-label-pill" data-label="${lbl}" style="padding:3px 9px;border-radius:6px;font-size:.69rem;font-weight:600;border:1px solid ${lbl === filterLabel ? "var(--nord9,#175CD3)" : "var(--nord4,#EAECF0)"};background:${lbl === filterLabel ? "var(--nord1,#344054)" : "var(--nord6,#F9FAFB)"};color:${lbl === filterLabel ? "#ffffff" : "var(--nord1,#344054)"};cursor:pointer">
                  ${lbl}
                </button>
              `).join("")}
            </div>
          </div>
        </nord-card>

        <!-- Contacts Grid -->
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(360px, 1fr));gap:12px">
          ${filtered.map((c) => {
            const linked = getLinkedContacts(c);
            return `
            <nord-card padding="m" style="border:1px solid var(--nord4,#EAECF0);border-radius:8px;background:#ffffff;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 1px 3px rgba(46,52,64,0.05)">
              <div>
                <div class="row between" style="margin-bottom:6px">
                  <div class="row" style="gap:8px">
                    <div style="width:38px;height:38px;border-radius:50%;background:var(--nord5,#EAECF0);color:var(--nord10,#1570EF);display:grid;place-items:center;font-weight:700;font-size:.85rem;border:1px solid var(--nord4,#EAECF0)">
                      ${c.name.split(" ").map((n) => n[0]).slice(0, 2).join("")}
                    </div>
                    <div>
                      <strong style="font-size:.9rem;display:block;line-height:1.2;color:var(--nord0,#101828)">${c.name}</strong>
                      <span class="muted" style="font-size:.72rem;color:var(--nord3,#667085)">${c.role}</span>
                    </div>
                  </div>
                  <nord-badge variant="${c.statusVariant || "neutral"}">${c.status}</nord-badge>
                </div>

                <!-- Labels Row -->
                <div style="display:flex;gap:4px;flex-wrap:wrap;margin:8px 0 6px">
                  ${(c.labels || []).map((l) => `
                    <span class="nr-card-label" data-card-label="${l}" style="display:inline-block;padding:2px 7px;border-radius:4px;font-size:.65rem;font-weight:600;background:var(--nord6,#F9FAFB);color:var(--nord1,#344054);border:1px solid var(--nord4,#EAECF0);cursor:pointer" title="Click to filter by ${l}">
                      #${l}
                    </span>
                  `).join("")}
                </div>

                <!-- LINKED CONTACTS ROW -->
                <div style="padding:6px 8px;background:rgba(94, 129, 172, 0.05);border-radius:6px;border:1px solid rgba(94, 129, 172, 0.15);margin:6px 0;font-size:.72rem">
                  <div class="row between" style="margin-bottom:4px">
                    <span style="font-weight:700;color:var(--nord10,#1570EF)">Linked Care Circle (${linked.length}):</span>
                    <button type="button" class="nr-start-link-btn" data-link-from="${c.id}" style="border:0;background:transparent;color:var(--nord10,#1570EF);font-size:.68rem;font-weight:700;cursor:pointer;padding:0">
                      + Link Contact
                    </button>
                  </div>
                  ${
                    linked.length
                      ? `
                    <div style="display:flex;gap:4px;flex-wrap:wrap">
                      ${linked.map((lc) => `
                        <span class="nr-jump-linked-contact" data-jump-to="${lc.id}" style="display:inline-flex;align-items:center;gap:3px;padding:2px 6px;border-radius:4px;background:#fff;border:1px solid var(--nord4,#EAECF0);cursor:pointer;font-size:.68rem;color:var(--nord0,#101828)" title="Jump to ${lc.name}">
                          <span style="color:var(--nord10,#1570EF);font-weight:700">${lc.name.split(" ")[0]}</span>
                          <span class="muted">(${lc.role.split(" ")[0]})</span>
                          <span class="nr-unlink-btn" data-unlink-pair="${c.id}:${lc.id}" style="color:var(--nord11,#B42318);margin-left:3px;font-weight:700" title="Unlink">×</span>
                        </span>
                      `).join("")}
                    </div>
                  `
                      : `<span class="muted" style="font-size:.68rem">No contacts linked yet. Click "+ Link Contact" to link care team.</span>`
                  }
                </div>

                <div style="padding:8px;background:var(--nord6,#F9FAFB);border-radius:6px;font-size:.74rem;line-height:1.45;margin:6px 0;display:flex;flex-direction:column;gap:3px;border:1px solid var(--nord5,#EAECF0)">
                  <div><strong style="color:var(--nord1,#344054)">ID / NPI:</strong> <span class="tnum" style="font-weight:600">${c.medicaidId}</span></div>
                  <div><strong style="color:var(--nord1,#344054)">Phone:</strong> <span class="tnum">${c.phone}</span></div>
                  ${c.fax ? `<div><strong style="color:var(--nord1,#344054)">eFax:</strong> <span class="tnum">${c.fax}</span></div>` : ""}
                  <div><strong style="color:var(--nord1,#344054)">Email:</strong> <span style="color:var(--nord10,#1570EF)">${c.email}</span></div>
                  <div class="muted"><strong style="color:var(--nord1,#344054)">Location:</strong> ${c.address}</div>
                </div>
              </div>

              <!-- Action Bar -->
              <div class="row" style="gap:6px;border-top:1px solid var(--nord4,#EAECF0);padding-top:8px;margin-top:6px;flex-wrap:wrap">
                <nord-button size="s" data-action-call="${c.phone}" title="Call ${c.name}">
                  ${icon("phone")}&nbsp;Call
                </nord-button>
                ${c.fax ? `
                  <nord-button size="s" data-action-fax="${c.fax}" title="Send eFax">
                    ${icon("printer")}&nbsp;Fax
                  </nord-button>
                ` : ""}
                <nord-button size="s" data-action-mail="${c.email}" title="Send Email">
                  ${icon("mail")}&nbsp;Email
                </nord-button>
                <nord-button size="s" data-action-chat="${c.phone}" title="Send SMS">
                  ${icon("chat")}&nbsp;SMS
                </nord-button>
                ${c.category === "Clients" ? `
                  <nord-button size="s" variant="primary" data-action-ehr="${c.id}" title="View Patient Chart">
                    ${icon("vitals")}&nbsp;EHR
                  </nord-button>
                ` : ""}
                ${c._fromApi ? `
                  <nord-button size="s" variant="plain" data-action-delete-contact="${c.id}" title="Delete Contact from Atlas" style="color:#B42318">
                    Delete
                  </nord-button>
                ` : ""}
              </div>
            </nord-card>
          `;
          }).join("")}
        </div>
      </div>
    `;

    // Filter categories
    container.querySelectorAll(".nr-cat-pill").forEach((b) => {
      b.onclick = () => {
        s.contactsState.filterCategory = b.getAttribute("data-cat");
        updateOSState((draft) => {
          draft.contactsState = s.contactsState;
        });
        this.render(container, ctx);
      };
    });

    // Filter labels
    container.querySelectorAll(".nr-label-pill").forEach((b) => {
      b.onclick = () => {
        s.contactsState.filterLabel = b.getAttribute("data-label");
        updateOSState((draft) => {
          draft.contactsState = s.contactsState;
        });
        this.render(container, ctx);
      };
    });

    // Click label chip on card to filter
    container.querySelectorAll(".nr-card-label").forEach((b) => {
      b.onclick = () => {
        s.contactsState.filterLabel = b.getAttribute("data-card-label");
        updateOSState((draft) => {
          draft.contactsState = s.contactsState;
        });
        this.render(container, ctx);
      };
    });

    // Jump to linked contact
    container.querySelectorAll(".nr-jump-linked-contact").forEach((b) => {
      b.onclick = (e) => {
        if (e.target.classList.contains("nr-unlink-btn")) return;
        const targetId = b.getAttribute("data-jump-to");
        const targetContact = contacts.find((c) => c.id === targetId);
        if (targetContact) {
          s.contactsState.searchQuery = targetContact.name;
          s.contactsState.filterCategory = "All";
          s.contactsState.filterLabel = "All";
          updateOSState((draft) => {
            draft.contactsState = s.contactsState;
          });
          this.render(container, ctx);
        }
      };
    });

    // Unlink pair
    container.querySelectorAll(".nr-unlink-btn").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const [idA, idB] = btn.getAttribute("data-unlink-pair").split(":");
        const contactA = contacts.find((c) => c.id === idA);
        const contactB = contacts.find((c) => c.id === idB);
        if (contactA) contactA.linkedContactIds = (contactA.linkedContactIds || []).filter((id) => id !== idB);
        if (contactB) contactB.linkedContactIds = (contactB.linkedContactIds || []).filter((id) => id !== idA);
        updateOSState((draft) => {
          draft.contactsState = s.contactsState;
        });
        this.render(container, ctx);
      };
    });

    // Start linking
    container.querySelectorAll(".nr-start-link-btn").forEach((btn) => {
      btn.onclick = () => {
        s.contactsState.activeLinkingContactId = btn.getAttribute("data-link-from");
        updateOSState((draft) => {
          draft.contactsState = s.contactsState;
        });
        this.render(container, ctx);
      };
    });

    // Cancel linking modal
    const cancelLinkBtn = container.querySelector("#btn-cancel-linking");
    if (cancelLinkBtn) {
      cancelLinkBtn.onclick = () => {
        s.contactsState.activeLinkingContactId = null;
        updateOSState((draft) => {
          draft.contactsState = s.contactsState;
        });
        this.render(container, ctx);
      };
    }

    // Confirm link button
    container.querySelectorAll("[data-confirm-link]").forEach((btn) => {
      btn.onclick = () => {
        const targetId = btn.getAttribute("data-confirm-link");
        const currentId = s.contactsState.activeLinkingContactId;
        const currentContact = contacts.find((c) => c.id === currentId);
        const targetContact = contacts.find((c) => c.id === targetId);
        if (currentContact && targetContact) {
          currentContact.linkedContactIds = currentContact.linkedContactIds || [];
          if (!currentContact.linkedContactIds.includes(targetId)) currentContact.linkedContactIds.push(targetId);

          targetContact.linkedContactIds = targetContact.linkedContactIds || [];
          if (!targetContact.linkedContactIds.includes(currentId)) targetContact.linkedContactIds.push(currentId);
        }
        s.contactsState.activeLinkingContactId = null;
        updateOSState((draft) => {
          draft.contactsState = s.contactsState;
        });
        this.render(container, ctx);
      };
    });

    // Search input
    const searchInp = container.querySelector("#contacts-search-input");
    if (searchInp) {
      searchInp.oninput = (e) => {
        s.contactsState.searchQuery = e.target.value;
        const currentActive = searchInp.selectionStart;
        this.render(container, ctx);
        const reInp = container.querySelector("#contacts-search-input");
        if (reInp) {
          reInp.focus();
          reInp.setSelectionRange(currentActive, currentActive);
        }
      };
    }

    // Toggle Add Workflow Panel
    const openWorkflowBtn = container.querySelector("#btn-open-add-workflow");
    if (openWorkflowBtn) {
      openWorkflowBtn.onclick = () => {
        s.contactsState.showAddWorkflow = true;
        updateOSState((draft) => {
          draft.contactsState = s.contactsState;
        });
        this.render(container, ctx);
      };
    }

    const closeWorkflowBtn = container.querySelector("#btn-close-add-workflow");
    if (closeWorkflowBtn) {
      closeWorkflowBtn.onclick = () => {
        s.contactsState.showAddWorkflow = false;
        updateOSState((draft) => {
          draft.contactsState = s.contactsState;
        });
        this.render(container, ctx);
      };
    }

    const cancelWorkflowBtn = container.querySelector("#btn-cancel-workflow");
    if (cancelWorkflowBtn) {
      cancelWorkflowBtn.onclick = () => {
        s.contactsState.showAddWorkflow = false;
        updateOSState((draft) => {
          draft.contactsState = s.contactsState;
        });
        this.render(container, ctx);
      };
    }

    // Submit Add Contact Workflow Form
    const addForm = container.querySelector("#add-contact-form");
    if (addForm) {
      addForm.onsubmit = (e) => {
        e.preventDefault();
        const cat = container.querySelector("#new-cat")?.value || "Caregivers";
        const role = container.querySelector("#new-role")?.value || "Staff Caregiver";
        const name = container.querySelector("#new-name")?.value;
        const phone = container.querySelector("#new-phone")?.value || "+1-414-555-0199";
        const mid = container.querySelector("#new-mid")?.value || "STAFF-" + Math.floor(1000 + Math.random() * 9000);
        const email = container.querySelector("#new-email")?.value || `${name.toLowerCase().replace(/\s+/g, ".")}@lakeshorehealth.com`;
        const fax = container.querySelector("#new-fax")?.value || "";
        const labelStr = container.querySelector("#new-labels")?.value || "";
        const labels = labelStr
          .split(",")
          .map((l) => l.trim())
          .filter(Boolean);

        const linkedIds = [];
        container.querySelectorAll('input[name="link-contact"]:checked').forEach((cb) => {
          linkedIds.push(cb.value);
        });

        const newId = `cnt-${Date.now()}`;
        const newContact = {
          id: newId,
          name,
          category: cat,
          role,
          medicaidId: mid,
          phone,
          email,
          fax,
          address: "Milwaukee Metro Area, WI",
          primaryCare: "Lakeshore Health Services",
          assignedWorker: "Active Staff",
          status: "Verified",
          statusVariant: "success",
          labels: labels.length ? labels : ["Active"],
          linkedContactIds: linkedIds,
        };

        // Bilaterally link to selected contacts
        linkedIds.forEach((lid) => {
          const target = contacts.find((c) => c.id === lid);
          if (target) {
            target.linkedContactIds = target.linkedContactIds || [];
            if (!target.linkedContactIds.includes(newId)) target.linkedContactIds.push(newId);
          }
        });

        contacts.unshift(newContact);
        s.contactsState.showAddWorkflow = false;
        updateOSState((draft) => {
          draft.contactsState = s.contactsState;
        });
        apiClient.contacts.create({
          name,
          category: cat === "Physicians" ? "Physician" : cat === "County & Payers" ? "Payer" : cat === "Caregivers" ? "Caregiver" : "Client",
          role,
          organization: mid,
          phone,
          fax,
          email,
          address: newContact.address,
          notes: labels.join(", "),
        }).then((res) => {
          if (res && res.id) {
            updateOSState((draft) => {
              const target = draft.contactsState?.contacts?.find((x) => x.id === newId);
              if (target) {
                target.id = res.id;
                target._fromApi = true;
              }
            });
            _contactsSource = res.source === "mongodb" ? "MongoDB Atlas" : "API";
            if (container.isConnected) this.render(container, ctx);
          }
        }).catch(() => showToast(`Saved ${name} locally (API offline).`, "warning"));
        this.render(container, ctx);
      };
    }

    // Delete Atlas-backed contact
    container.querySelectorAll("[data-action-delete-contact]").forEach((btn) => {
      btn.onclick = () => {
        const cid = btn.getAttribute("data-action-delete-contact");
        apiClient.contacts.remove(cid).then(() => {
          updateOSState((draft) => {
            if (draft.contactsState?.contacts) {
              draft.contactsState.contacts = draft.contactsState.contacts.filter((x) => x.id !== cid);
            }
          });
          if (container.isConnected) this.render(container, ctx);
        }).catch(() => showToast("Failed to delete contact.", "error"));
      };
    });

    // Quick action: Call -> switches to voice module
    container.querySelectorAll("[data-action-call]").forEach((b) => {
      b.onclick = () => {
        const phone = b.getAttribute("data-action-call");
        s.voiceState = s.voiceState || { dialNumber: "", activeCall: null, callLogs: [] };
        s.voiceState.dialNumber = phone;
        if (ctx.onSwitchTab) ctx.onSwitchTab("voice");
      };
    });

    // Quick action: Fax -> switches to fax module
    container.querySelectorAll("[data-action-fax]").forEach((b) => {
      b.onclick = () => {
        if (ctx.onSwitchTab) ctx.onSwitchTab("fax");
      };
    });

    // Quick action: Email -> switches to email module
    container.querySelectorAll("[data-action-mail]").forEach((b) => {
      b.onclick = () => {
        if (ctx.onSwitchTab) ctx.onSwitchTab("email");
      };
    });

    // Quick action: SMS -> switches to messaging module
    container.querySelectorAll("[data-action-chat]").forEach((b) => {
      b.onclick = () => {
        if (ctx.onSwitchTab) ctx.onSwitchTab("messaging");
      };
    });

    // Quick action: EHR -> switches to EHR module
    container.querySelectorAll("[data-action-ehr]").forEach((b) => {
      b.onclick = () => {
        if (ctx.onSwitchTab) ctx.onSwitchTab("ehr");
      };
    });
  },
};
