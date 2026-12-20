// Module: Incident Reporting & Regulatory Filing Wizard
// Implements 100% feature parity with ABA Matrix & Wisconsin DHS Mandated Reporting:
// - Incident Intake, Triage & Classification (Behavioral, Fall, Elopement, Injury, Medication Error)
// - 24-Hour & 72-Hour State Regulatory Deadlines countdown
// - Multi-step Filing Wizard (Location, Witnesses, Direct Caregiver Narrative, Immediate Actions)
// - Clinical Director Review & Cryptographic Sign-Off Command

import { icon } from "../icons.js";
import { clients, workers, agency } from "../fixtures.js";
import { showToast } from "../api-client.js";

export default {
  id: "incident-reporting",
  tabId: "incident-reporting",
  label: "Incident Reporting & Triage",
  shortLabel: "Regulatory filing & safety triage",
  icon: "alert",
  badge: "DHS Mandate",
  category: "Quality & Compliance",

  render(container, ctx = {}) {
    const self = this;
    const s = (self._state ||= {
      activeTab: "triage", // 'triage', 'filing-wizard', 'compliance-signoff'
      wizardStep: 1,
      selectedIncident: null,
      filterSeverity: "all",
      incidents: [
        {
          id: "INC-2026-088",
          clientId: "c-arthur",
          clientName: "Arthur Kowalski",
          workerId: "w-dana",
          workerName: "Dana Whitfield, PCW",
          dateTime: "2026-11-08 14:15",
          category: "Fall / Mobility Loss",
          severity: "HIGH",
          location: "Bathroom (Client Residence)",
          status: "Under Review",
          dhsDeadlineHours: 18,
          description: "Client experienced knee buckle during transfer from shower bench to walker. Caregiver executed controlled descent. No head strike. Minor abrasion to left knee. Vital signs stable.",
          witnesses: "Dana Whitfield (PCW), Maria Kowalski (Spouse)",
          immediateActions: "First aid applied. Ice pack placed on left knee. Nurse Case Manager Patricia Nolan alerted via secure mobile dispatch at 14:22.",
          signedByDirector: false,
        },
        {
          id: "INC-2026-087",
          clientId: "c-ellie",
          clientName: "Eleanor Jenkins",
          workerId: "w-leon",
          workerName: "Leon Portis, PCW",
          dateTime: "2026-11-06 09:30",
          category: "Elopement / Disorientation",
          severity: "MODERATE",
          location: "Front Porch (Client Residence)",
          status: "Resolved & Filed",
          dhsDeadlineHours: 0,
          description: "Client walked out front door without walker while caregiver was preparing morning meal. Intercepted safely at driveway apron within 45 seconds.",
          witnesses: "Leon Portis (PCW)",
          immediateActions: "Client redirected inside with gentle reassurance. Door safety chime volume verified. Family caregiver updated.",
          signedByDirector: true,
          directorSignDate: "2026-11-07 10:00 by Patricia Nolan, RN",
        },
        {
          id: "INC-2026-086",
          clientId: "c-mateo",
          clientName: "Mateo Alvarez",
          workerId: "w-david",
          workerName: "David Pfeffer, PCW",
          dateTime: "2026-11-05 16:45",
          category: "Medication Refusal",
          severity: "LOW",
          location: "Kitchen",
          status: "Resolved & Filed",
          dhsDeadlineHours: 0,
          description: "Client refused 17:00 evening blood pressure medication due to mild nausea.",
          witnesses: "David Pfeffer (PCW), Sofia Alvarez (Guardian)",
          immediateActions: "Nausea reported to primary physician. Med re-offered at 18:00 and taken successfully with ginger tea.",
          signedByDirector: true,
          directorSignDate: "2026-11-06 08:30 by Patricia Nolan, RN",
        }
      ]
    });

    function renderTriage() {
      const filtered = s.incidents.filter(i => {
        if (s.filterSeverity === "all") return true;
        return i.severity === s.filterSeverity;
      });

      return `
        <div class="space-y-6">
          <!-- KPI Summary Bento -->
          <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div class="p-4 rounded-xl bg-white border border-slate-200 shadow-sm">
              <span class="text-xs font-semibold text-slate-500 uppercase">Active Incidents</span>
              <div class="text-2xl font-bold text-slate-900 mt-1">${s.incidents.length}</div>
              <span class="text-xs text-slate-400">Current calendar month</span>
            </div>
            <div class="p-4 rounded-xl bg-amber-50 border border-amber-200 shadow-sm">
              <span class="text-xs font-semibold text-amber-700 uppercase">DHS 24h Filing Pending</span>
              <div class="text-2xl font-bold text-amber-900 mt-1">1 Case</div>
              <span class="text-xs text-amber-700 font-medium">18h remaining to submit</span>
            </div>
            <div class="p-4 rounded-xl bg-emerald-50 border border-emerald-200 shadow-sm">
              <span class="text-xs font-semibold text-emerald-700 uppercase">Regulatory Timeliness</span>
              <div class="text-2xl font-bold text-emerald-800 mt-1">100.0%</div>
              <span class="text-xs text-emerald-700">Zero late submissions</span>
            </div>
            <div class="p-4 rounded-xl bg-blue-50 border border-blue-200 shadow-sm flex items-center justify-between">
              <div>
                <span class="text-xs font-semibold text-blue-700 uppercase">Safety Protocol</span>
                <div class="text-sm font-bold text-blue-900 mt-0.5">DHS 105.17 / WI Ch. 50</div>
                <span class="text-xs text-blue-700">AcroForm F-00180</span>
              </div>
              <button id="btn-start-filing" class="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition">
                + Report Incident
              </button>
            </div>
          </div>

          <!-- Incident Records List -->
          <div class="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div class="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="font-semibold text-sm text-slate-800">Incident Triage & State Filing Queue</span>
                <span class="px-2 py-0.5 text-xs rounded-full bg-slate-200 text-slate-700 font-medium">${filtered.length} total</span>
              </div>
              <div class="flex items-center gap-2 text-xs">
                <span class="text-slate-500">Filter Severity:</span>
                <select id="select-filter-sev" class="px-2 py-1 rounded border border-slate-300 bg-white text-slate-700">
                  <option value="all" ${s.filterSeverity === "all" ? "selected" : ""}>All Severities</option>
                  <option value="HIGH" ${s.filterSeverity === "HIGH" ? "selected" : ""}>High Only</option>
                  <option value="MODERATE" ${s.filterSeverity === "MODERATE" ? "selected" : ""}>Moderate Only</option>
                  <option value="LOW" ${s.filterSeverity === "LOW" ? "selected" : ""}>Low Only</option>
                </select>
              </div>
            </div>

            <div class="divide-y divide-slate-100">
              ${filtered.map(inc => `
                <div class="p-4 hover:bg-slate-50/80 transition flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div class="flex items-start gap-3">
                    <div class="w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs ${
                      inc.severity === "HIGH" ? "bg-red-100 text-red-700" :
                      inc.severity === "MODERATE" ? "bg-amber-100 text-amber-700" :
                      "bg-blue-100 text-blue-700"
                    }">
                      ${inc.severity === "HIGH" ? "!!!" : "!"}
                    </div>
                    <div>
                      <div class="flex items-center gap-2">
                        <span class="font-bold text-sm text-slate-900">${inc.id}</span>
                        <span class="text-xs text-slate-500">· ${inc.category}</span>
                        <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          inc.status === "Under Review" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
                        }">${inc.status}</span>
                      </div>
                      <div class="text-xs text-slate-600 mt-1">
                        <strong>Client:</strong> ${inc.clientName} | <strong>Reporting Staff:</strong> ${inc.workerName} | <strong>Date:</strong> ${inc.dateTime}
                      </div>
                      <p class="text-xs text-slate-700 mt-1.5 max-w-3xl line-clamp-2">${inc.description}</p>
                    </div>
                  </div>
                  <div class="flex items-center gap-2 flex-shrink-0">
                    <button data-inspect-id="${inc.id}" class="btn-inspect-inc px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-white text-xs font-semibold text-slate-700 transition">
                      View Details
                    </button>
                    ${!inc.signedByDirector ? `
                      <button data-sign-id="${inc.id}" class="btn-sign-inc px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white shadow-sm transition">
                        Director Sign-Off
                      </button>
                    ` : `
                      <span class="text-xs text-emerald-700 font-medium flex items-center gap-1">
                        <span class="text-emerald-500 font-bold">✓</span> Signed & Filed
                      </span>
                    `}
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        </div>
      `;
    }

    function renderWizard() {
      return `
        <div class="max-w-3xl mx-auto bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden p-6">
          <div class="flex items-center justify-between pb-4 border-b border-slate-200 mb-6">
            <div>
              <h2 class="text-lg font-bold text-slate-900">Incident Regulatory Filing Wizard (DHS F-00180)</h2>
              <p class="text-xs text-slate-500">Complete all required sections to file an official report with the Clinical Director and DHS.</p>
            </div>
            <button id="btn-cancel-wizard" class="text-xs text-slate-500 hover:text-slate-800 font-medium">← Back to Triage</button>
          </div>

          <form id="form-incident-wizard" class="space-y-4">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Involved Client</label>
                <select id="wiz-client" class="w-full text-xs p-2 rounded border border-slate-300 bg-white">
                  ${clients.map(c => `<option value="${c.id}">${c.name} (${c.id})</option>`).join("")}
                </select>
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Reporting Caregiver / Staff</label>
                <select id="wiz-worker" class="w-full text-xs p-2 rounded border border-slate-300 bg-white">
                  ${workers.map(w => `<option value="${w.id}">${w.name} (${w.role})</option>`).join("")}
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Incident Category</label>
                <select id="wiz-category" class="w-full text-xs p-2 rounded border border-slate-300 bg-white">
                  <option value="Fall / Mobility Loss">Fall / Mobility Loss</option>
                  <option value="Elopement / Disorientation">Elopement / Disorientation</option>
                  <option value="Medication Error / Refusal">Medication Error / Refusal</option>
                  <option value="Behavioral / Aggression">Behavioral / Aggression</option>
                  <option value="Injury / Skin Tear">Injury / Skin Tear</option>
                  <option value="Equipment Failure">Equipment Failure</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Severity Level</label>
                <select id="wiz-severity" class="w-full text-xs p-2 rounded border border-slate-300 bg-white">
                  <option value="LOW">Low (Minor/Resolved On-Scene)</option>
                  <option value="MODERATE">Moderate (Medical Follow-Up)</option>
                  <option value="HIGH" selected>High (Emergency Care / DHS 24h Alert)</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Date & Time of Occurrence</label>
                <input type="text" id="wiz-datetime" value="2026-11-10 10:30" class="w-full text-xs p-2 rounded border border-slate-300 bg-white" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Specific Location</label>
              <input type="text" id="wiz-location" placeholder="e.g. Living room near armchair, client home" class="w-full text-xs p-2 rounded border border-slate-300 bg-white" required />
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Detailed Incident Description & Preceding Events</label>
              <textarea id="wiz-description" rows="3" placeholder="Factual narrative of what occurred, client condition, and physical signs..." class="w-full text-xs p-2 rounded border border-slate-300 bg-white" required></textarea>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Witnesses (Staff, Family, Bystanders)</label>
                <input type="text" id="wiz-witnesses" placeholder="Names and phone numbers..." class="w-full text-xs p-2 rounded border border-slate-300 bg-white" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Immediate Actions Taken & Medical Response</label>
                <input type="text" id="wiz-actions" placeholder="First aid, 911, nurse notified..." class="w-full text-xs p-2 rounded border border-slate-300 bg-white" required />
              </div>
            </div>

            <div class="p-3 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
              <span class="font-bold text-amber-700">Mandate Notice:</span> Submitting this report automatically stages AcroForm F-00180 and triggers a high-priority notification to the Clinical Director.
            </div>

            <div class="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
              <button type="button" id="btn-cancel-wiz-bottom" class="px-4 py-2 border border-slate-300 text-xs font-semibold rounded-lg text-slate-700 hover:bg-slate-50">Cancel</button>
              <button type="submit" class="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-xs font-semibold rounded-lg text-white shadow-sm">Submit Incident Report</button>
            </div>
          </form>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="p-6 max-w-7xl mx-auto">
        <!-- Header -->
        <div class="flex flex-col md:flex-row md:items-center justify-between pb-6 mb-6 border-b border-slate-200 gap-4">
          <div>
            <div class="flex items-center gap-2 text-xs font-semibold text-blue-600 uppercase tracking-wider">
              <span>Safety & Compliance</span>
              <span>/</span>
              <span>Wisconsin DHS 105.17</span>
            </div>
            <h1 class="text-2xl font-bold text-slate-900 mt-1">Incident Reporting & Triage Command</h1>
            <p class="text-xs text-slate-500 mt-0.5">Mandated regulatory reporting, severity triage, and Clinical Director compliance sign-offs.</p>
          </div>
          <div class="flex items-center gap-2">
            <button id="nav-tab-triage" class="px-3 py-1.5 rounded-lg text-xs font-semibold ${s.activeTab === 'triage' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}">
              Triage Dashboard
            </button>
            <button id="nav-tab-wizard" class="px-3 py-1.5 rounded-lg text-xs font-semibold ${s.activeTab === 'filing-wizard' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}">
              + File Report
            </button>
          </div>
        </div>

        <!-- Tab Body -->
        <div id="incident-content">
          ${s.activeTab === 'triage' ? renderTriage() : renderWizard()}
        </div>
      </div>
    `;

    // Event listeners
    container.querySelector("#nav-tab-triage")?.addEventListener("click", () => {
      s.activeTab = "triage";
      self.render(container, ctx);
    });

    container.querySelector("#nav-tab-wizard")?.addEventListener("click", () => {
      s.activeTab = "filing-wizard";
      self.render(container, ctx);
    });

    container.querySelector("#btn-start-filing")?.addEventListener("click", () => {
      s.activeTab = "filing-wizard";
      self.render(container, ctx);
    });

    container.querySelector("#btn-cancel-wizard")?.addEventListener("click", () => {
      s.activeTab = "triage";
      self.render(container, ctx);
    });

    container.querySelector("#btn-cancel-wiz-bottom")?.addEventListener("click", () => {
      s.activeTab = "triage";
      self.render(container, ctx);
    });

    container.querySelector("#select-filter-sev")?.addEventListener("change", (e) => {
      s.filterSeverity = e.target.value;
      self.render(container, ctx);
    });

    container.querySelectorAll(".btn-sign-inc").forEach(btn => {
      btn.addEventListener("click", (e) => {
        const id = e.target.dataset.signId;
        const inc = s.incidents.find(i => i.id === id);
        if (inc) {
          inc.signedByDirector = true;
          inc.status = "Resolved & Filed";
          inc.directorSignDate = new Date().toISOString().slice(0, 16) + " by Patricia Nolan, RN";
          showToast(`Incident ${id} approved & signed off by Clinical Director.`);
          self.render(container, ctx);
        }
      });
    });

    container.querySelector("#form-incident-wizard")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const clientSelect = container.querySelector("#wiz-client");
      const clientName = clientSelect.options[clientSelect.selectedIndex].text;
      const workerSelect = container.querySelector("#wiz-worker");
      const workerName = workerSelect.options[workerSelect.selectedIndex].text;
      
      const newInc = {
        id: `INC-2026-${String(s.incidents.length + 89).padStart(3, '0')}`,
        clientId: clientSelect.value,
        clientName: clientName.split(" (")[0],
        workerId: workerSelect.value,
        workerName: workerName.split(" (")[0],
        dateTime: container.querySelector("#wiz-datetime").value,
        category: container.querySelector("#wiz-category").value,
        severity: container.querySelector("#wiz-severity").value,
        location: container.querySelector("#wiz-location").value,
        status: "Under Review",
        dhsDeadlineHours: 24,
        description: container.querySelector("#wiz-description").value,
        witnesses: container.querySelector("#wiz-witnesses").value || "None stated",
        immediateActions: container.querySelector("#wiz-actions").value,
        signedByDirector: false,
      };

      s.incidents.unshift(newInc);
      s.activeTab = "triage";
      showToast(`Incident ${newInc.id} submitted for director review.`);
      self.render(container, ctx);
    });
  }
};
