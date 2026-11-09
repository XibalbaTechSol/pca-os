// Module: Electronic Health Record (EHR)
// Dedicated module for a standard patient roster (client list) plus the
// longitudinal clinical chart: ICD-10 diagnoses, e-MAR medications, vitals,
// and AI Medical Necessity summaries.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";
import { viewVaultPdf, viewFormPdf } from "../pdf-viewer.js";
import { showToast } from "../api-client.js";

// Classify a record into a roster status bucket from its CRM status text.
function statusBucket(rec) {
  const t = (rec.crmStatus || "").toLowerCase();
  if (t.startsWith("active")) return "Active";
  if (t.includes("intake") || t.includes("new") || t.includes("referral")) return "Intake";
  return "Other";
}

export default {
  id: "ehr",
  tabId: "ehr",
  label: "Clinical EHR Chart",
  shortLabel: "Patient roster, chart, ICD-10, e-MAR & vitals",
  icon: "vitals",
  badge: "Clinical",
  category: "Clinical & Care",

  render(container, ctx = {}) {
    const s = getOSState();
    const records = s.ehrCrmRecords || {};
    const clientList = Object.values(records);

    // Empty state: no charts at all.
    if (!clientList.length) {
      container.innerHTML = `
        <nord-card padding="l" style="text-align:center">
          <div style="font-size:2rem;opacity:.4">${icon("vitals")}</div>
          <h2 style="margin:8px 0 4px;font-size:1.1rem">No EHR patient charts yet</h2>
          <p class="muted" style="margin:0;font-size:.82rem">Admit a referral from the Referrals &amp; Intake module to open a longitudinal chart here.</p>
        </nord-card>`;
      return;
    }

    // getOSState() returns a fresh snapshot each call, so cross-method mutation
    // of `s` does not persist — read view/filter/active with local defaults and
    // persist changes through updateOSState in the handlers.
    const view = s.ehrView || "list";
    const activeId = (s.activeEhrId && records[s.activeEhrId]) ? s.activeEhrId : clientList[0].clientId;

    if (view === "chart") {
      this._renderChart(container, ctx, records[activeId] || clientList[0], clientList);
    } else {
      this._renderRoster(container, ctx, clientList);
    }
  },

  // -------------------------------------------------------------------------
  // PATIENT ROSTER (the client list)
  // -------------------------------------------------------------------------
  _renderRoster(container, ctx, clientList) {
    const s = getOSState();
    const filter = s.ehrListFilter || "All";
    const counts = { All: clientList.length, Active: 0, Intake: 0, Other: 0 };
    clientList.forEach((c) => (counts[statusBucket(c)] += 1));
    const chips = ["All", "Active", "Intake"].filter((k) => k === "All" || counts[k] > 0);
    const shown = clientList.filter((c) => filter === "All" || statusBucket(c) === filter);

    const rows = shown.map((c) => {
      const dx = (c.diagnoses && c.diagnoses[0]) || { code: "—", desc: "" };
      const bucket = statusBucket(c);
      const chipCls = bucket === "Active" ? "success" : bucket === "Intake" ? "warn" : "";
      const search = [c.name, c.mid || c.medicaidId, c.program, dx.code, dx.desc, c.assignedPcw, c.assignedRn]
        .join(" ").toLowerCase().replace(/"/g, "");
      return `
        <tr class="ehr-row" data-open-chart="${c.clientId}" data-search="${search}"
            style="cursor:pointer;border-top:1px solid var(--nord5,#e5e9f0)">
          <td style="padding:9px 10px">
            <strong style="color:var(--nord0,#2e3440)">${c.name}</strong>
            <div class="muted" style="font-size:.68rem">DOB ${c.dob}</div>
          </td>
          <td style="padding:9px 10px"><code class="tnum">${c.mid || c.medicaidId}</code></td>
          <td style="padding:9px 10px;font-size:.74rem">${c.program}</td>
          <td style="padding:9px 10px;font-size:.74rem">
            <strong class="tnum" style="color:var(--nord10,#5e81ac)">${dx.code}</strong>
            <span class="muted"> · ${(c.diagnoses || []).length} active</span>
          </td>
          <td style="padding:9px 10px;font-size:.73rem">${c.assignedPcw ? c.assignedPcw.split(" (")[0] : "Unassigned"}</td>
          <td style="padding:9px 10px"><span class="chip ${chipCls}">${c.crmStatus}</span></td>
          <td style="padding:9px 10px;text-align:right">${icon("vitals")}</td>
        </tr>`;
    }).join("");

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <nord-card padding="m" style="background:#fff;border:1px solid var(--nord4,#d8dee9)">
          <div class="row between" style="flex-wrap:wrap;gap:12px">
            <div>
              <span class="badge-ai">${icon("vitals")} Electronic Health Record · Patient Roster</span>
              <h2 style="margin:4px 0 2px;font-size:1.25rem;color:var(--nord0,#2e3440)">Active Patient Charts</h2>
              <p class="muted" style="margin:0;font-size:.78rem">${clientList.length} longitudinal charts · select a patient to open their clinical record.</p>
            </div>
            <div style="min-width:220px;flex:1;max-width:340px">
              <div style="position:relative">
                <span style="position:absolute;left:9px;top:50%;transform:translateY(-50%);opacity:.5">${icon("search")}</span>
                <input id="ehr-search" class="nr-input" placeholder="Search name, MID, program, Dx, PCW…"
                       style="padding-left:30px" />
              </div>
            </div>
          </div>
          <div class="row" style="gap:6px;margin-top:12px;flex-wrap:wrap">
            ${chips.map((k) => `
              <button type="button" class="ehr-filter" data-filter="${k}"
                style="font:inherit;font-size:.72rem;font-weight:600;cursor:pointer;padding:4px 11px;border-radius:999px;
                       border:1px solid ${k === filter ? "var(--nord10,#5e81ac)" : "var(--nord4,#d8dee9)"};
                       background:${k === filter ? "var(--rachel-ai-bg)" : "#fff"};
                       color:${k === filter ? "var(--rachel-ai)" : "var(--nord3,#4c566a)"}">
                ${k} (${counts[k]})
              </button>`).join("")}
          </div>
        </nord-card>

        <nord-card padding="s" style="background:#fff;border:1px solid var(--nord4,#d8dee9)">
          <div style="overflow-x:auto">
            <table style="width:100%;border-collapse:collapse;font-size:.78rem">
              <thead>
                <tr style="text-align:left;color:var(--nord3,#4c566a);font-size:.68rem;text-transform:uppercase;letter-spacing:.04em">
                  <th style="padding:8px 10px">Patient</th>
                  <th style="padding:8px 10px">Medicaid MID</th>
                  <th style="padding:8px 10px">Program</th>
                  <th style="padding:8px 10px">Primary Dx</th>
                  <th style="padding:8px 10px">Primary PCW</th>
                  <th style="padding:8px 10px">Intake / PA Status</th>
                  <th style="padding:8px 10px"></th>
                </tr>
              </thead>
              <tbody id="ehr-roster-body">${rows}</tbody>
            </table>
            <div id="ehr-no-results" class="muted" style="display:none;padding:18px;text-align:center;font-size:.8rem">
              No patients match your search.
            </div>
          </div>
        </nord-card>
      </div>`;

    // Row → open chart
    container.querySelectorAll("[data-open-chart]").forEach((tr) => {
      tr.onclick = () => {
        const id = tr.getAttribute("data-open-chart");
        updateOSState((d) => { d.activeEhrId = id; d.ehrView = "chart"; });
        getOSState().activeEhrId = id;
        getOSState().ehrView = "chart";
        this.render(container, ctx);
      };
    });
    // Status filter chips
    container.querySelectorAll(".ehr-filter").forEach((b) => {
      b.onclick = () => {
        const f = b.getAttribute("data-filter");
        updateOSState((d) => { d.ehrListFilter = f; });
        getOSState().ehrListFilter = f;
        this.render(container, ctx);
      };
    });
    // Live search without re-render (keeps input focus)
    const searchEl = container.querySelector("#ehr-search");
    const noRes = container.querySelector("#ehr-no-results");
    if (searchEl) {
      searchEl.oninput = () => {
        const q = searchEl.value.trim().toLowerCase();
        let visible = 0;
        container.querySelectorAll(".ehr-row").forEach((tr) => {
          const match = !q || tr.getAttribute("data-search").includes(q);
          tr.style.display = match ? "" : "none";
          if (match) visible += 1;
        });
        if (noRes) noRes.style.display = visible ? "none" : "block";
      };
    }
  },

  // -------------------------------------------------------------------------
  // LONGITUDINAL CHART (one patient)
  // -------------------------------------------------------------------------
  _renderChart(container, ctx, rec, clientList) {
    const s = getOSState();
    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
          <div class="row" style="gap:8px;margin-bottom:10px">
            <nord-button size="s" variant="plain" id="btn-ehr-back">${icon("route")}&nbsp;Patient List</nord-button>
            <div class="row" style="gap:6px;flex-wrap:wrap">
              ${clientList.map((c) => `
                <nord-button size="s" variant="${c.clientId === rec.clientId ? "primary" : "default"}" data-select-ehr="${c.clientId}">
                  ${c.name.split(" ")[0]}
                </nord-button>`).join("")}
            </div>
          </div>
          <div class="row between" style="flex-wrap:wrap;gap:12px">
            <div>
              <span class="badge-ai">${icon("vitals")} Electronic Health Record · Certified Stage 3 EHR</span>
              <h2 style="margin:4px 0 2px;font-size:1.25rem;color:var(--nord0,#2e3440)">
                ${rec.name} · Longitudinal Clinical Patient Chart
              </h2>
              <p class="muted" style="margin:0;font-size:.78rem;color:var(--nord3,#4c566a)">
                DOB: <strong>${rec.dob}</strong> · Medicaid MID: <code class="tnum" style="background:var(--nord6,#eceff4);padding:1px 5px;border-radius:4px">${rec.mid || rec.medicaidId}</code> · Program: <strong>${rec.program}</strong>
              </p>
            </div>
            <div class="row" style="gap:6px;align-items:center">
              <button
                type="button"
                id="btn-ehr-gear-config"
                style="padding:6px 12px;font-size:.74rem;background:#eff6ff;color:#0284c7;border:1px solid #bae6fd;border-radius:6px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;gap:4px"
              >
                ${icon("settings")}&nbsp;Configure EHR
              </button>
              <nord-button size="s" variant="plain" id="btn-ehr-add-vitals">${icon("plus")}&nbsp;Log Vitals</nord-button>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:10px;margin-top:14px;padding:10px;background:var(--nord6,#eceff4);border-radius:6px;border:1px solid var(--nord5,#e5e9f0);font-size:.75rem">
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Allergies</span>
              <div style="font-weight:700;color:var(--nord11,#bf616a)">${rec.allergies || "No Known Drug Allergies (NKDA)"}</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Code Status</span>
              <div style="font-weight:700;color:var(--nord10,#5e81ac)">${rec.codeStatus || "Full Code"}</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Blood Pressure</span>
              <div class="tnum" style="font-weight:700">${rec.vitals.bp}</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Heart Rate / SpO2</span>
              <div class="tnum" style="font-weight:700">${rec.vitals.hr} · ${rec.vitals.spo2}</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Fall Risk</span>
              <div style="font-weight:700;color:var(--nord11,#bf616a)">${rec.fallRisk || "Screen on next visit"}</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">F2F Compliance</span>
              <div style="font-weight:700;color:var(--nord14,#a3be8c)">${rec.f2fStatus}</div>
            </div>
          </div>
        </nord-card>

        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">
          <div style="display:flex;flex-direction:column;gap:14px">
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:10px">
                <span class="badge-ai">${icon("wound")} ICD-10-CM Clinical Diagnoses</span>
                <nord-badge variant="highlight">${rec.diagnoses.length} Active</nord-badge>
              </div>
              <div style="display:flex;flex-direction:column;gap:6px">
                ${rec.diagnoses.map((d, i) => `
                  <div style="padding:8px 10px;border:1px solid var(--nord5,#e5e9f0);border-radius:6px;background:${i === 0 ? "rgba(94, 129, 172, 0.05)" : "#ffffff"};display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:.76rem">
                    <div>
                      <strong class="tnum" style="color:var(--nord10,#5e81ac);font-size:.82rem">${d.code}</strong>
                      <div style="color:var(--nord0,#2e3440);margin-top:2px">${d.desc}</div>
                    </div>
                    <span class="chip ${i === 0 ? "info" : ""}">${i === 0 ? "Primary Dx" : "Secondary"}</span>
                  </div>`).join("")}
              </div>
            </nord-card>

            <!-- Track 2: Interactive e-MAR (Electronic Medication Administration Record) & High-Risk Med Sentinel -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:8px;flex-wrap:wrap;gap:6px">
                <div>
                  <span class="badge-ai">${icon("pill")} Interactive e-MAR &amp; Medication Sentinel</span>
                  <div class="muted" style="font-size:.70rem;margin-top:2px">Wis. Admin. Code § DHS 107.112 · PCW Prompting &amp; RN Delegation</div>
                </div>
                <nord-badge variant="danger">High-Risk Meds Active</nord-badge>
              </div>

              <!-- Shift Filter Tabs -->
              <div class="row" style="gap:5px;margin-bottom:10px;flex-wrap:wrap">
                ${["all", "morning", "evening"].map((sh) => `
                  <button type="button" class="nr-emar-shift-btn" data-shift-filter="${sh}"
                          style="font:inherit;font-size:.70rem;font-weight:600;padding:3px 9px;border-radius:999px;cursor:pointer;
                                 border:1px solid ${(s.eMarState?.selectedShift || "all") === sh ? "var(--nord10,#5e81ac)" : "var(--nord4,#d8dee9)"};
                                 background:${(s.eMarState?.selectedShift || "all") === sh ? "var(--rachel-ai-bg)" : "#fff"};
                                 color:${(s.eMarState?.selectedShift || "all") === sh ? "var(--rachel-ai)" : "var(--nord3,#4c566a)"}">
                    ${sh === "all" ? "All Shifts" : sh === "morning" ? "Morning 08:00 AM" : "Evening 08:00 PM"}
                  </button>
                `).join("")}
              </div>

              ${rec.clientId === "c-arthur" ? `
                <!-- Arthur Kowalski High-Risk Eliquis Anticoagulant Sentinel Card -->
                <div style="padding:10px;border-radius:6px;background:#fef2f2;border:1px solid #fecaca;margin-bottom:10px;font-size:.74rem">
                  <div class="row between" style="margin-bottom:4px">
                    <strong style="color:#991b1b;font-size:.78rem">🛡️ High-Risk Anticoagulant Sentinel: Eliquis (apixaban) 5mg BID</strong>
                    <nord-badge variant="danger">Hemorrhage Precaution</nord-badge>
                  </div>
                  <div style="color:#7f1d1d;line-height:1.4;margin-bottom:6px">
                    Client has Atrial Fibrillation (I48.91). Under Wis. Admin. Code § DHS 107.112, PCWs prompt self-administration. <strong>Mandatory Safety Checkpoints:</strong>
                  </div>
                  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;font-size:.70rem;color:#374151">
                    <div>✅ Electric safety razor only (No blades)</div>
                    <div>✅ Gait belt pivot transfer mandatory</div>
                    <div>✅ Inspect for skin ecchymosis/petechiae</div>
                    <div>✅ Verbal self-admin confirmation</div>
                  </div>
                </div>
              ` : ""}

              <!-- Medication Administration Entries -->
              <div style="display:flex;flex-direction:column;gap:8px">
                ${(s.eMarState?.medicationLogs || []).filter((m) => m.clientId === rec.clientId && ((s.eMarState?.selectedShift || "all") === "all" || m.shift === (s.eMarState?.selectedShift || "all"))).map((m) => `
                  <div style="padding:10px;border-radius:6px;border:1px solid ${m.highRiskSentinel ? "#fca5a5" : "var(--nord4,#d8dee9)"};background:${m.highRiskSentinel ? "#fff5f5" : "var(--nord6,#eceff4)"};font-size:.74rem">
                    <div class="row between" style="margin-bottom:4px">
                      <strong style="color:var(--nord0,#2e3440);font-size:.8rem">${m.medName}</strong>
                      <span class="chip ${m.status === "PROMPTED_TAKEN" ? "success" : m.status === "PENDING" ? "warn" : "danger"}">
                        ${m.status === "PROMPTED_TAKEN" ? `Taken (${m.promptTime})` : m.status === "PENDING" ? "Scheduled" : m.status}
                      </span>
                    </div>
                    <div class="muted" style="margin-bottom:4px">
                      Dosage: <strong>${m.dosage}</strong> · Window: <span class="tnum">${m.window}</span>
                    </div>
                    ${m.notes ? `<div style="font-size:.70rem;color:#4b5563;margin-bottom:6px;background:rgba(255,255,255,0.7);padding:4px 6px;border-radius:4px">${m.notes}</div>` : ""}
                    <div class="row" style="gap:6px;flex-wrap:wrap">
                      <nord-button size="s" variant="${m.status === "PROMPTED_TAKEN" ? "plain" : "primary"}" data-record-emar="${m.id}">
                        ${icon("check")}&nbsp;${m.status === "PROMPTED_TAKEN" ? "Re-Verify Prompt" : "Record PCW Prompt"}
                      </nord-button>
                      <nord-button size="s" variant="plain" data-escalate-emar="${m.id}" style="color:#b91c1c">
                        ${icon("shield")}&nbsp;Escalate Variance to RN
                      </nord-button>
                    </div>
                  </div>
                `).join("")}
              </div>

              <!-- Clinical Variances & Escalation Log -->
              ${(s.eMarState?.escalations || []).filter((e) => e.clientId === rec.clientId).length > 0 ? `
                <div style="margin-top:10px;padding:8px;border-radius:6px;background:#fefce8;border:1px solid #fef08a;font-size:.72rem">
                  <strong style="color:#854d0e;display:block;margin-bottom:4px">Real-Time Clinical Variance Escalations:</strong>
                  ${(s.eMarState?.escalations || []).filter((e) => e.clientId === rec.clientId).map((e) => `
                    <div style="padding:4px 6px;border-radius:4px;background:#fff;margin-bottom:4px;border:1px solid #fef08a">
                      <div class="row between"><strong>${e.reason}</strong><span class="muted tnum">${e.timestamp}</span></div>
                      <div style="color:#4b5563;margin-top:2px">${e.clinicalNotes}</div>
                      <div class="muted" style="margin-top:2px;font-size:.68rem">${e.rnStatus} · Hash: <code>${e.hash}</code></div>
                    </div>
                  `).join("")}
                </div>
              ` : ""}
            </nord-card>
          </div>

          <div style="display:flex;flex-direction:column;gap:14px">
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:10px">
                <span class="badge-ai">${icon("spark")} Nurse Rachel AI Clinical Scribe</span>
                <nord-badge variant="success">Wis. DHS 107.112 Compliant</nord-badge>
              </div>
              <div style="margin-bottom:12px">
                <strong style="font-size:.78rem;display:block;margin-bottom:4px;color:var(--nord1,#3b4252)">RN Supervisory Bedside Assessment Note:</strong>
                <div style="padding:10px;border-radius:6px;background:var(--nord6,#eceff4);font-size:.75rem;line-height:1.5;color:var(--nord0,#2e3440);border:1px solid var(--nord5,#e5e9f0)">
                  ${rec.rawNurseNotes}
                </div>
              </div>
              <div>
                <strong style="font-size:.78rem;display:block;margin-bottom:4px;color:var(--nord10,#5e81ac)">Nurse Rachel Synthesized Medical Necessity Justification:</strong>
                <div style="padding:10px;border-radius:6px;background:rgba(94, 129, 172, 0.08);border:1px solid rgba(94, 129, 172, 0.25);font-size:.75rem;line-height:1.5;color:var(--nord0,#2e3440)">
                  ${rec.aiSummarizedNarrative}
                </div>
              </div>
            </nord-card>

            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:10px">
                <span class="badge-ai">${icon("clock")} Clinical Encounters &amp; Regulatory Milestones</span>
                <nord-badge variant="neutral">Audit Ready</nord-badge>
              </div>
              <div style="display:flex;flex-direction:column;gap:8px;font-size:.75rem">
                <div class="row between" style="padding:7px 10px;border-radius:5px;border:1px solid var(--nord5,#e5e9f0);background:#fff">
                  <div><strong>Physician 30-Day Face-to-Face Visit</strong><div class="muted">${rec.physician}</div></div>
                  <span class="chip success">${rec.f2fDate}</span>
                </div>
                <div class="row between" style="padding:7px 10px;border-radius:5px;border:1px solid var(--nord5,#e5e9f0);background:#fff">
                  <div><strong>RN 60-Day In-Person Supervisory Evaluation</strong><div class="muted">${rec.assignedRn || "Patricia Nolan, RN, BSN"}</div></div>
                  <span class="chip info">Current · Due in 28d</span>
                </div>
                <div class="row between" style="padding:7px 10px;border-radius:5px;border:1px solid var(--nord5,#e5e9f0);background:#fff">
                  <div><strong>PCW Care Plan Delivery &amp; Delegated Tasks</strong><div class="muted">${rec.assignedPcw}</div></div>
                  <span class="chip success">Active Weekly</span>
                </div>
              </div>
            </nord-card>

            <!-- STATUTORY FORMS GENERATOR (1-CLICK AUTOFILL FROM EHR) -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9);border-top:3px solid #2563eb">
              <div class="row between" style="margin-bottom:10px;flex-wrap:wrap;gap:8px">
                <div>
                  <span class="badge-ai">${icon("doc")} Statutory State &amp; CMS Form Generator</span>
                  <h3 style="margin:2px 0 0;font-size:1.02rem;color:var(--nord0,#2e3440)">Autofill Official Government Forms from ${rec.name}'s Chart</h3>
                  <p class="muted" style="margin:0;font-size:.72rem">1-click populate patient demographics, ICD-10 codes, physician orders, and Lakeshore Health agency profile into authentic state AcroForms.</p>
                </div>
                <nord-badge variant="success">10 Forms Ready</nord-badge>
              </div>

              <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(240px, 1fr));gap:8px;max-height:280px;overflow-y:auto;padding-right:4px">
                ${[
                  { id: "F-11018", title: "Prior Auth Request (PA/RF)", desc: "119 Fields · ForwardHealth T1019 Personal Care" },
                  { id: "F-11133", title: "Wisconsin PCST Screening Tool", desc: "199 Fields · DHS 107.112 ADL Assessment" },
                  { id: "CMS-485", title: "Home Health Plan of Care (POC)", desc: "27 Fields · Medicare & Title XIX POC" },
                  { id: "F-11136", title: "Personal Care Addendum", desc: "168 Fields · Overnight & Behavioral" },
                  { id: "F-11134", title: "PCA Provider & Client Acknowledgment", desc: "7 Fields · Rights & Delegated Duties" },
                  { id: "F-11049", title: "Client Rights & Responsibilities", desc: "4 Fields · Wis. Admin. Code § DHS 105.17" },
                  { id: "F-82009", title: "Consent for ROI", desc: "8 Fields · Wis. Stat. § 146.82 Mandatory Notice" },
                  { id: "F-00180", title: "Caregiver Background BID", desc: "5 Fields · Wis. Stat. § 50.065 & DHS 12" },
                  { id: "F-11042", title: "Nursing Assessment & Plan", desc: "3 Fields · Skilled Nursing Interventions" },
                  { id: "F-11075", title: "Discharge & Transfer Summary", desc: "2 Fields · Service Termination" },
                ].map(form => `
                  <div style="padding:8px 10px;border-radius:6px;border:1px solid #cbd5e1;background:#f8fafc;display:flex;flex-direction:column;justify-content:space-between">
                    <div>
                      <div class="row between">
                        <strong style="font-size:.78rem;color:#0f172a">${form.id} · ${form.title}</strong>
                      </div>
                      <div class="muted" style="font-size:.68rem;margin:2px 0 6px">${form.desc}</div>
                    </div>
                    <div class="row" style="gap:6px">
                      <button
                        type="button"
                        class="nr-ehr-fill-form-btn"
                        data-form-id="${form.id}"
                        data-client-id="${rec.clientId}"
                        data-client-name="${rec.name}"
                        style="flex:1;padding:4px 8px;font-size:.70rem;background:#2563eb;color:#fff;border:none;border-radius:4px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:3px"
                      >
                        ${icon("sparkles")}&nbsp;Fill from Chart
                      </button>
                      <button
                        type="button"
                        class="nr-ehr-view-pdf-btn"
                        data-form-id="${form.id}"
                        data-client-id="${rec.clientId}"
                        data-client-name="${rec.name}"
                        style="padding:4px 8px;font-size:.70rem;background:#fff;color:#0369a1;border:1px solid #cbd5e1;border-radius:4px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;gap:3px"
                      >
                        ${icon("doc")}&nbsp;View PDF
                      </button>
                    </div>
                  </div>
                `).join("")}
              </div>
            </nord-card>

            <!-- Patient Document Vault & Sealed Statutory Records -->
            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:10px">
                <span class="badge-ai">${icon("doc")} Patient Vault &amp; Sealed Statutory Records</span>
                <nord-badge variant="highlight">${(rec.savedFiles || []).length} Sealed</nord-badge>
              </div>
              <div style="display:flex;flex-direction:column;gap:6px;max-height:260px;overflow-y:auto">
                ${(rec.savedFiles || []).map((f) => `
                  <div style="padding:8px 10px;border:1px solid var(--nord5,#e5e9f0);border-radius:6px;background:#ffffff;display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:.74rem">
                    <div style="min-width:0;flex:1">
                      <strong style="color:var(--nord0,#2e3440);display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${f.name}">${f.name}</strong>
                      <div class="muted" style="font-size:.68rem">${f.type} · ${f.date || f.uploadedAt || "Sealed"}</div>
                    </div>
                    <button
                      class="nr-sso-trigger-pill"
                      data-ehr-view-pdf="${f.id}"
                      data-doc-name="${f.name}"
                      data-doc-type="${f.type}"
                      data-doc-hash="${f.hash}"
                      style="padding:4px 8px;font-size:.72rem;background:#2563eb;color:#fff;border:none;border-radius:4px;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;gap:4px"
                    >
                      ${icon("eye")}&nbsp;View PDF
                    </button>
                  </div>
                `).join("")}
              </div>
            </nord-card>
          </div>
        </div>
      </div>`;

    const back = container.querySelector("#btn-ehr-back");
    if (back) back.onclick = () => {
      updateOSState((d) => { d.ehrView = "list"; });
      getOSState().ehrView = "list";
      this.render(container, ctx);
    };

    const gearEhrBtn = container.querySelector("#btn-ehr-gear-config");
    if (gearEhrBtn && ctx.onSwitchTab) {
      gearEhrBtn.onclick = () => {
        updateOSState((d) => { d.settingsActiveTab = "ehr"; });
        ctx.onSwitchTab("settings");
      };
    }

    container.querySelectorAll(".nr-ehr-fill-form-btn").forEach((btn) => {
      btn.onclick = () => {
        const formId = btn.getAttribute("data-form-id");
        const clientId = btn.getAttribute("data-client-id");
        const clientName = btn.getAttribute("data-client-name");
        updateOSState((st) => {
          if (!st.formsManager) st.formsManager = {};
          st.formsManager.selectedFormId = formId;
          st.formsManager.selectedClientId = clientId;
          st.formsManager.studioMode = "filler";
          st.formsManager.activeView = "studio";
        }, {
          app: "Agency OS",
          tool: "fill_form_from_ehr_chart",
          status: "PERMITTED",
          detail: `Populated statutory form ${formId} from ${clientName}'s EHR chart and Lakeshore Health agency profile.`,
        });
        showToast(`Autofilled Form ${formId} from ${clientName}'s EHR Chart & Lakeshore Health Agency Profile!`, "success");
        if (ctx.onSwitchTab) ctx.onSwitchTab("forms-manager");
      };
    });

    container.querySelectorAll(".nr-ehr-view-pdf-btn").forEach((btn) => {
      btn.onclick = () => {
        const formId = btn.getAttribute("data-form-id");
        const clientId = btn.getAttribute("data-client-id");
        const clientName = btn.getAttribute("data-client-name");
        viewFormPdf(formId, clientId);
      };
    });

    container.querySelectorAll("[data-select-ehr]").forEach((btn) => {
      btn.onclick = () => {
        const id = btn.getAttribute("data-select-ehr");
        updateOSState((d) => { d.activeEhrId = id; });
        getOSState().activeEhrId = id;
        this.render(container, ctx);
      };
    });

    container.querySelectorAll("[data-ehr-view-pdf]").forEach((btn) => {
      btn.onclick = () => {
        const docId = btn.getAttribute("data-ehr-view-pdf");
        const docName = btn.getAttribute("data-doc-name");
        const docType = btn.getAttribute("data-doc-type");
        const docHash = btn.getAttribute("data-doc-hash");
        viewVaultPdf(docId, docName, docType, docHash);
      };
    });

    container.querySelectorAll(".nr-emar-shift-btn").forEach((btn) => {
      btn.onclick = () => {
        const sh = btn.getAttribute("data-shift-filter");
        updateOSState((d) => {
          if (!d.eMarState) d.eMarState = {};
          d.eMarState.selectedShift = sh;
        });
        this.render(container, ctx);
      };
    });

    container.querySelectorAll("[data-record-emar]").forEach((btn) => {
      btn.onclick = () => {
        const medId = btn.getAttribute("data-record-emar");
        const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        updateOSState((d) => {
          if (!d.eMarState) return;
          const log = (d.eMarState.medicationLogs || []).find((m) => m.id === medId);
          if (log) {
            log.status = "PROMPTED_TAKEN";
            log.promptTime = now;
            log.giver = "Dana Whitfield, PCW";
            log.notes = `PCW verified self-administration at ${now} with fluid assistance. Client alert and oriented.`;
          }
        }, {
          app: "Agency EHR",
          tool: "record_emar_prompt",
          status: "PERMITTED",
          detail: `Recorded PCW medication self-administration prompt for ${rec.name} at ${now}.`,
        });
        this.render(container, ctx);
      };
    });

    container.querySelectorAll("[data-escalate-emar]").forEach((btn) => {
      btn.onclick = () => {
        const medId = btn.getAttribute("data-escalate-emar");
        const log = (s.eMarState?.medicationLogs || []).find((m) => m.id === medId);
        const medName = log ? log.medName : "Medication";
        const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        updateOSState((d) => {
          if (!d.eMarState) return;
          d.eMarState.escalations.unshift({
            id: "esc-" + Date.now(),
            timestamp: `Today ${now}`,
            clientId: rec.clientId,
            clientName: rec.name,
            medName: medName,
            escalatedBy: "Dana Whitfield, PCW",
            supervisingRn: "Patricia Nolan, RN, BSN",
            reason: "Anticoagulant Precaution: Minor Petechiae Observed",
            clinicalNotes: `PCW observed minor 1cm superficial petechiae on forearm during morning ADL assist. Vital signs stable. Escalated to RN Patricia Nolan per protocol.`,
            rnStatus: "RN Telemetry Alert Active",
            statusVariant: "danger",
            hash: "0xesc_" + Math.random().toString(16).slice(2, 10),
          });
        }, {
          app: "Agency EHR",
          tool: "escalate_clinical_variance",
          status: "PERMITTED",
          detail: `Clinical variance escalated to RN Patricia Nolan for ${rec.name} (${medName}).`,
        });
        this.render(container, ctx);
      };
    });

    const vitalsBtn = container.querySelector("#btn-ehr-add-vitals");
    if (vitalsBtn) vitalsBtn.onclick = () => {
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      updateOSState((d) => {
        if (d.ehrCrmRecords[rec.clientId]) {
          d.ehrCrmRecords[rec.clientId].vitals.bp = "130/76 mmHg";
          d.ehrCrmRecords[rec.clientId].vitals.hr = "72 bpm";
          d.ehrCrmRecords[rec.clientId].vitals.spo2 = "98%";
        }
      }, {
        app: "Agency EHR",
        tool: "log_patient_vitals",
        status: "PERMITTED",
        detail: `Updated longitudinal vitals for ${rec.name} at ${now}.`,
      });
      this.render(container, ctx);
    };
  },
};
