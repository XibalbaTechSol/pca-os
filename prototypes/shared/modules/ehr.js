// Module: Electronic Health Record (EHR)
// Dedicated module for a standard patient roster (client list) plus the
// longitudinal clinical chart: ICD-10 diagnoses, e-MAR medications, vitals,
// and AI Medical Necessity summaries.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";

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
            <nord-button size="s" variant="plain" id="btn-ehr-add-vitals">${icon("plus")}&nbsp;Log Vitals</nord-button>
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

            <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
              <div class="row between" style="margin-bottom:10px">
                <span class="badge-ai">${icon("pill")} Electronic MAR &amp; Clinical Alerts</span>
                <nord-badge variant="danger">High-Risk Meds Active</nord-badge>
              </div>
              <div style="display:flex;flex-direction:column;gap:8px">
                ${rec.medications.map((m) => `
                  <div style="padding:10px;border-radius:6px;border:1px solid var(--nord4,#d8dee9);background:var(--nord6,#eceff4);font-size:.75rem">
                    <div class="row between" style="margin-bottom:4px">
                      <strong style="color:var(--nord0,#2e3440);font-size:.8rem">${m.name}</strong>
                      <span class="tnum" style="color:var(--nord3,#4c566a);font-weight:600">${m.schedule}</span>
                    </div>
                    <div style="padding:5px 8px;border-radius:4px;background:${/HIGH-RISK/i.test(m.alert) ? "rgba(191, 97, 106, 0.12)" : "rgba(163, 190, 140, 0.15)"};color:${/HIGH-RISK/i.test(m.alert) ? "var(--nord11,#bf616a)" : "var(--nord14,#4c7a34)"};font-weight:600;font-size:.71rem;border:1px solid ${/HIGH-RISK/i.test(m.alert) ? "rgba(191, 97, 106, 0.3)" : "rgba(163, 190, 140, 0.3)"}">
                      ${m.alert}
                    </div>
                  </div>`).join("")}
              </div>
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
          </div>
        </div>
      </div>`;

    const back = container.querySelector("#btn-ehr-back");
    if (back) back.onclick = () => {
      updateOSState((d) => { d.ehrView = "list"; });
      getOSState().ehrView = "list";
      this.render(container, ctx);
    };

    container.querySelectorAll("[data-select-ehr]").forEach((btn) => {
      btn.onclick = () => {
        const id = btn.getAttribute("data-select-ehr");
        updateOSState((d) => { d.activeEhrId = id; });
        getOSState().activeEhrId = id;
        this.render(container, ctx);
      };
    });

    const vitalsBtn = container.querySelector("#btn-ehr-add-vitals");
    if (vitalsBtn) vitalsBtn.onclick = () => {
      const bp = window.prompt("Enter Blood Pressure (e.g. 128/76 mmHg):", rec.vitals.bp);
      if (bp) {
        updateOSState((d) => { d.ehrCrmRecords[rec.clientId].vitals.bp = bp; });
        getOSState().ehrCrmRecords[rec.clientId].vitals.bp = bp;
        this.render(container, ctx);
      }
    };
  },
};
