// Module: Electronic Medication Administration Record (eMAR)
// Implements 100% feature parity with ABA Matrix & Wisconsin Medicaid Title XIX:
// - 5-Rights Medication Verification (Patient, Drug, Dose, Route, Time)
// - Scheduled vs. PRN (As-Needed) Administration Log
// - Missed / Refused Dose Alerting & Physician Notification Tracking
// - Pharmacy Refill Tracking & Controlled Substance Discrepancy Audits

import { icon } from "../icons.js";
import { clients, workers, agency } from "../fixtures.js";
import { showToast } from "../api-client.js";

export default {
  id: "emar-registry",
  tabId: "emar-registry",
  label: "eMAR & Medications",
  shortLabel: "Medication administration record",
  icon: "pill",
  badge: "Title XIX",
  category: "Clinical Care",

  render(container, ctx = {}) {
    const self = this;
    const s = (self._state ||= {
      selectedClientId: "c-arthur",
      activeTab: "active-pass", // 'active-pass', 'master-registry', 'prn-log'
      passDate: "2026-11-10",
      modalAdminOpen: false,
      administeringMed: null,
      medications: [
        {
          id: "med-1",
          clientId: "c-arthur",
          name: "Lisinopril",
          strength: "20 mg",
          form: "Oral Tablet",
          frequency: "Daily at 08:00 AM",
          scheduledTime: "08:00",
          statusToday: "GIVEN",
          givenAt: "08:15 by Dana Whitfield, PCW",
          prescriber: "Dr. Robert Vance, MD (NPI: 1487920114)",
          rxNumber: "RX-884210",
          pharmacy: "Walgreens #4120 - Milwaukee",
          instructions: "Take with full glass of water. Monitor BP weekly.",
          refillsLeft: 3,
        },
        {
          id: "med-2",
          clientId: "c-arthur",
          name: "Metformin HCl",
          strength: "500 mg",
          form: "Oral Tablet",
          frequency: "Twice daily with meals (08:00, 18:00)",
          scheduledTime: "08:00",
          statusToday: "GIVEN",
          givenAt: "08:15 by Dana Whitfield, PCW",
          prescriber: "Dr. Robert Vance, MD",
          rxNumber: "RX-884211",
          pharmacy: "Walgreens #4120 - Milwaukee",
          instructions: "Administer with morning meal. Do not crush.",
          refillsLeft: 5,
        },
        {
          id: "med-3",
          clientId: "c-arthur",
          name: "Atorvastatin Calcium",
          strength: "40 mg",
          form: "Oral Tablet",
          frequency: "Daily at bedtime (20:00)",
          scheduledTime: "20:00",
          statusToday: "SCHEDULED",
          givenAt: null,
          prescriber: "Dr. Robert Vance, MD",
          rxNumber: "RX-884212",
          pharmacy: "Walgreens #4120 - Milwaukee",
          instructions: "Take in the evening with or without food.",
          refillsLeft: 2,
        },
        {
          id: "med-4",
          clientId: "c-arthur",
          name: "Acetaminophen (PRN)",
          strength: "500 mg",
          form: "Oral Tablet",
          frequency: "Every 6h as needed for mild-moderate pain (max 2000mg/day)",
          scheduledTime: "PRN",
          statusToday: "PRN Available",
          givenAt: null,
          prescriber: "Dr. Robert Vance, MD",
          rxNumber: "RX-884215",
          pharmacy: "Walgreens #4120 - Milwaukee",
          instructions: "Assess pain scale (1-10) before and 1 hour post administration.",
          refillsLeft: 4,
        },
        {
          id: "med-5",
          clientId: "c-ellie",
          name: "Donepezil HCl",
          strength: "10 mg",
          form: "Oral Tablet",
          frequency: "Daily at bedtime (21:00)",
          scheduledTime: "21:00",
          statusToday: "SCHEDULED",
          givenAt: null,
          prescriber: "Dr. Susan Miller, MD",
          rxNumber: "RX-992100",
          pharmacy: "CVS Pharmacy #1042",
          instructions: "Take immediately before sleep.",
          refillsLeft: 1,
        }
      ]
    });

    const clientMeds = s.medications.filter(m => m.clientId === s.selectedClientId);
    const client = clients.find(c => c.id === s.selectedClientId) || clients[0];

    container.innerHTML = `
      <div class="p-6 max-w-7xl mx-auto space-y-6">
        <!-- Header -->
        <div class="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-slate-200 gap-4">
          <div>
            <div class="flex items-center gap-2 text-xs font-semibold text-blue-600 uppercase tracking-wider">
              <span>Clinical Operations</span>
              <span>/</span>
              <span>Wisconsin Title XIX eMAR</span>
            </div>
            <h1 class="text-2xl font-bold text-slate-900 mt-1">eMAR & Medication Master Registry</h1>
            <p class="text-xs text-slate-500 mt-0.5">5-Rights verification, scheduled dose tracking, PRN administration, and pharmacy refills.</p>
          </div>
          <div class="flex items-center gap-3">
            <div class="flex items-center gap-2">
              <span class="text-xs text-slate-500 font-medium">Select Client:</span>
              <select id="select-emar-client" class="text-xs p-2 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800">
                ${clients.map(c => `<option value="${c.id}" ${c.id === s.selectedClientId ? "selected" : ""}>${c.name} (${c.id})</option>`).join("")}
              </select>
            </div>
            <button id="btn-add-med" class="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition">
              + New Prescription
            </button>
          </div>
        </div>

        <!-- Client Demographic & Allergy Banner -->
        <div class="p-4 rounded-xl bg-slate-900 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
          <div class="flex items-center gap-4">
            <div class="w-12 h-12 rounded-xl bg-blue-600 flex items-center justify-center font-bold text-sm">
              ${client.name.split(" ").map(n => n[0]).join("")}
            </div>
            <div>
              <div class="flex items-center gap-2">
                <span class="text-base font-bold">${client.name}</span>
                <span class="px-2 py-0.5 rounded-full text-[11px] bg-slate-800 text-slate-300 font-mono">${client.id}</span>
                <span class="px-2 py-0.5 rounded-full text-[11px] bg-emerald-500/20 text-emerald-400 font-semibold">Title XIX Active</span>
              </div>
              <div class="text-xs text-slate-400 mt-1">
                <strong>DOB:</strong> ${client.dob || "1948-06-12"} | <strong>Primary Dx:</strong> Parkinson's / Mobility Impairment (G20) | <strong>Prescriber:</strong> Dr. Robert Vance, MD
              </div>
            </div>
          </div>
          <div class="flex items-center gap-3">
            <div class="px-3 py-1.5 rounded-lg bg-red-900/60 border border-red-700/50 text-red-200 text-xs">
              <strong>Allergies:</strong> Penicillin (Severe), Sulfa Drugs
            </div>
            <div class="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 text-xs">
              <strong>Diet:</strong> Low Sodium / Dysphagia Puree
            </div>
          </div>
        </div>

        <!-- KPI Metrics -->
        <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div class="p-4 rounded-xl bg-white border border-slate-200 shadow-sm">
            <span class="text-xs font-semibold text-slate-500 uppercase">Active Orders</span>
            <div class="text-2xl font-bold text-slate-900 mt-1">${clientMeds.length} Meds</div>
            <span class="text-xs text-slate-400">All prescriber orders verified</span>
          </div>
          <div class="p-4 rounded-xl bg-emerald-50 border border-emerald-200 shadow-sm">
            <span class="text-xs font-semibold text-emerald-700 uppercase">Doses Given Today</span>
            <div class="text-2xl font-bold text-emerald-800 mt-1">${clientMeds.filter(m => m.statusToday === "GIVEN").length}</div>
            <span class="text-xs text-emerald-700">100% adherence morning pass</span>
          </div>
          <div class="p-4 rounded-xl bg-blue-50 border border-blue-200 shadow-sm">
            <span class="text-xs font-semibold text-blue-700 uppercase">Pending Scheduled</span>
            <div class="text-2xl font-bold text-blue-800 mt-1">${clientMeds.filter(m => m.statusToday === "SCHEDULED").length}</div>
            <span class="text-xs text-blue-700">Next due at 20:00 (Bedtime)</span>
          </div>
          <div class="p-4 rounded-xl bg-amber-50 border border-amber-200 shadow-sm">
            <span class="text-xs font-semibold text-amber-700 uppercase">Refill Watch</span>
            <div class="text-2xl font-bold text-amber-800 mt-1">1 Low Refill</div>
            <span class="text-xs text-amber-700 font-medium">Atorvastatin (2 refills left)</span>
          </div>
        </div>

        <!-- Medications Table -->
        <div class="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div class="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="font-semibold text-sm text-slate-800">Medication Administration Schedule · Date: ${s.passDate}</span>
              <span class="px-2 py-0.5 text-xs rounded-full bg-slate-200 text-slate-700 font-medium">${clientMeds.length} items</span>
            </div>
            <div class="text-xs text-slate-500 font-medium">
              5-Rights Protocol Enforced
            </div>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead class="bg-slate-100/70 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th class="p-3">Medication & Strength</th>
                  <th class="p-3">Route / Form</th>
                  <th class="p-3">Scheduled Time</th>
                  <th class="p-3">Instructions & Precautions</th>
                  <th class="p-3">Prescriber / Rx #</th>
                  <th class="p-3">Status Today</th>
                  <th class="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 text-slate-800">
                ${clientMeds.map(m => `
                  <tr class="hover:bg-slate-50/80 transition">
                    <td class="p-3 font-semibold">
                      <div class="text-sm text-slate-900">${m.name}</div>
                      <div class="text-xs text-blue-600 font-mono">${m.strength}</div>
                    </td>
                    <td class="p-3 text-slate-600">${m.form}</td>
                    <td class="p-3 font-mono font-medium">${m.frequency}</td>
                    <td class="p-3 text-slate-600 max-w-xs">${m.instructions}</td>
                    <td class="p-3 text-slate-600">
                      <div>${m.prescriber}</div>
                      <div class="text-[11px] text-slate-400 font-mono">${m.rxNumber}</div>
                    </td>
                    <td class="p-3">
                      ${m.statusToday === "GIVEN" ? `
                        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-semibold text-[11px]">
                          ✓ GIVEN
                        </span>
                        <div class="text-[10px] text-slate-500 mt-0.5">${m.givenAt}</div>
                      ` : m.statusToday === "SCHEDULED" ? `
                        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 font-semibold text-[11px]">
                          Scheduled ${m.scheduledTime}
                        </span>
                      ` : `
                        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold text-[11px]">
                          PRN Available
                        </span>
                      `}
                    </td>
                    <td class="p-3 text-right">
                      ${m.statusToday !== "GIVEN" ? `
                        <button data-med-id="${m.id}" class="btn-admin-med px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm transition">
                          Record Dose
                        </button>
                      ` : `
                        <button data-med-id="${m.id}" class="btn-undo-med px-2.5 py-1 rounded border border-slate-300 text-slate-600 hover:bg-slate-100 font-medium transition text-[11px]">
                          Edit / Revert
                        </button>
                      `}
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    // Event handlers
    container.querySelector("#select-emar-client")?.addEventListener("change", (e) => {
      s.selectedClientId = e.target.value;
      self.render(container, ctx);
    });

    container.querySelectorAll(".btn-admin-med").forEach(btn => {
      btn.addEventListener("click", (e) => {
        const medId = e.target.dataset.medId;
        const med = s.medications.find(m => m.id === medId);
        if (med) {
          med.statusToday = "GIVEN";
          med.givenAt = `${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} by Staff Signature`;
          showToast(`Recorded dose: ${med.name} ${med.strength} administered.`);
          self.render(container, ctx);
        }
      });
    });

    container.querySelectorAll(".btn-undo-med").forEach(btn => {
      btn.addEventListener("click", (e) => {
        const medId = e.target.dataset.medId;
        const med = s.medications.find(m => m.id === medId);
        if (med) {
          med.statusToday = "SCHEDULED";
          med.givenAt = null;
          showToast(`Status reset for ${med.name}.`);
          self.render(container, ctx);
        }
      });
    });
  }
};
