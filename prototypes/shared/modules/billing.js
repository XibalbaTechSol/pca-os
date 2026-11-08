// Module: ForwardHealth LTC Claims Billing & Revenue Cycle
// Dedicated module for X12 837P claim batches, 999 functional acknowledgments, 835 remittances, and Day-61 recoupment watch.
import { icon } from "../icons.js";
import { getOSState, updateOSState } from "../os-state.js";

const DEFAULT_CLAIMS = [
  {
    id: "CLM-2026-9041",
    client: "Arthur Kowalski",
    mid: "4490112940",
    payer: "ForwardHealth Title XIX",
    code: "T1019 (Personal Care)",
    units: 160,
    rate: "$5.84/u",
    amount: "$934.40",
    batch: "BATCH-837P-0422",
    status: "999 Accepted",
    statusVariant: "success",
    daysAging: 12,
  },
  {
    id: "CLM-2026-9042",
    client: "Eleanor Vance",
    mid: "4490118832",
    payer: "ForwardHealth Title XIX",
    code: "T1019 (Personal Care)",
    units: 128,
    rate: "$5.84/u",
    amount: "$747.52",
    batch: "BATCH-837P-0422",
    status: "999 Accepted",
    statusVariant: "success",
    daysAging: 12,
  },
  {
    id: "CLM-2026-9043",
    client: "Arthur Kowalski",
    mid: "4490112940",
    payer: "ForwardHealth Title XIX",
    code: "T1019 (Personal Care)",
    units: 160,
    rate: "$5.84/u",
    amount: "$934.40",
    batch: "BATCH-837P-0423 (Held)",
    status: "Day-61 Watch",
    statusVariant: "danger",
    daysAging: 54,
  },
  {
    id: "CLM-2026-9044",
    client: "Eleanor Vance",
    mid: "4490118832",
    payer: "ForwardHealth Title XIX",
    code: "T1019 (Personal Care)",
    units: 128,
    rate: "$5.84/u",
    amount: "$747.52",
    batch: "BATCH-837P-0424",
    status: "Ready to Transmit",
    statusVariant: "highlight",
    daysAging: 2,
  },
];

export default {
  id: "billing",
  tabId: "billing",
  label: "LTC Claims Billing",
  shortLabel: "837P batches, 999 EDI & Day-61 recoupments",
  icon: "dollar",
  badge: "Claims",
  category: "Operations & Compliance",
  render(container, ctx = {}) {
    const s = getOSState();
    if (!s.billingState) {
      s.billingState = {
        claims: [...DEFAULT_CLAIMS],
        filter: "All",
      };
    }

    const { claims, filter } = s.billingState;
    const filtered = filter === "All" ? claims : claims.filter((c) => c.status.toLowerCase().includes(filter.toLowerCase()));

    const totalBilled = claims.reduce((acc, c) => acc + parseFloat(c.amount.replace("$", "")), 0);
    const heldAmount = claims
      .filter((c) => c.statusVariant === "danger")
      .reduce((acc, c) => acc + parseFloat(c.amount.replace("$", "")), 0);

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;width:100%">
        <!-- Top Status Card -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
          <div class="row between" style="flex-wrap:wrap;gap:12px">
            <div>
              <span class="badge-ai">${icon("dollar")} ForwardHealth Title XIX EDI Revenue Cycle</span>
              <h2 style="margin:4px 0 2px;font-size:1.25rem;color:var(--nord0,#2e3440)">
                LTC Professional Claims · 837P / 999 / 835 EDI Transmission
              </h2>
              <p class="muted" style="margin:0;font-size:.78rem;color:var(--nord3,#4c566a)">
                Automated scrub against Wisconsin Medicaid MMIS edits, EVV hour parity cross-check, and Day-61 lockout rescue.
              </p>
            </div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              <nord-button size="s" variant="primary" id="btn-generate-837p">
                ${icon("spark")}&nbsp;Generate 837P EDI Batch
              </nord-button>
              <nord-button size="s" variant="plain" id="btn-simulate-999">
                ${icon("refresh")}&nbsp;Fetch 999 Acknowledgments
              </nord-button>
            </div>
          </div>

          <!-- Billing Metrics Grid -->
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px;margin-top:14px;padding:12px;background:var(--nord6,#eceff4);border-radius:6px;border:1px solid var(--nord5,#e5e9f0);font-size:.75rem">
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Clean Claim Rate</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord14,#4c7a34)">98.4% Clean</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Total In-Flight Billing</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord0,#2e3440)">$${totalBilled.toFixed(2)}</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Day-61 Recoupment Risk</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord11,#bf616a)">$${heldAmount.toFixed(2)} (1 Claim)</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Trading Partner ID</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord10,#5e81ac)">#44910 (WIXIX)</div>
            </div>
          </div>
        </nord-card>

        <!-- Claims Table Card -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
          <div class="row between" style="margin-bottom:12px;flex-wrap:wrap;gap:8px">
            <span class="badge-ai">${icon("doc")} Electronic Claims Ledger (${claims.length} Batched Claims)</span>
            <div class="row" style="gap:6px">
              ${["All", "Accepted", "Watch", "Ready"].map((f) => `
                <button type="button" class="nr-billing-filter" data-filter="${f}" style="padding:4px 10px;border-radius:6px;font-size:.72rem;font-weight:600;border:1px solid ${filter === f ? "var(--nord10,#5e81ac)" : "var(--nord4,#d8dee9)"};background:${filter === f ? "var(--nord10,#5e81ac)" : "#ffffff"};color:${filter === f ? "#ffffff" : "var(--nord0,#2e3440)"};cursor:pointer">
                  ${f}
                </button>
              `).join("")}
            </div>
          </div>

          <div style="overflow-x:auto">
            <table style="width:100%;border-collapse:collapse;font-size:.76rem">
              <thead>
                <tr style="background:var(--nord6,#eceff4);text-align:left;border-bottom:1px solid var(--nord4,#d8dee9)">
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Claim ID &amp; Batch</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Client Name &amp; MID</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">HCPCS Code &amp; Units</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Total Billed</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">Aging / Days</th>
                  <th style="padding:8px 10px;color:var(--nord1,#3b4252)">EDI Status &amp; Gate</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map((c) => `
                  <tr style="border-bottom:1px solid var(--nord5,#e5e9f0)">
                    <td style="padding:9px 10px">
                      <strong class="tnum" style="color:var(--nord10,#5e81ac)">${c.id}</strong>
                      <div class="muted" style="font-size:.68rem">${c.batch}</div>
                    </td>
                    <td style="padding:9px 10px">
                      <strong>${c.client}</strong>
                      <div class="muted tnum" style="font-size:.68rem">MID: ${c.mid}</div>
                    </td>
                    <td style="padding:9px 10px">
                      <div>${c.code}</div>
                      <span class="tnum" style="font-weight:600">${c.units} units @ ${c.rate}</span>
                    </td>
                    <td class="tnum" style="padding:9px 10px;font-weight:700;font-size:.82rem;color:var(--nord0,#2e3440)">
                      ${c.amount}
                    </td>
                    <td class="tnum" style="padding:9px 10px">
                      <span style="color:${c.daysAging > 50 ? "var(--nord11,#bf616a)" : "var(--nord3,#4c566a)"};font-weight:${c.daysAging > 50 ? "700" : "500"}">${c.daysAging} days</span>
                    </td>
                    <td style="padding:9px 10px">
                      <nord-badge variant="${c.statusVariant}">${c.status}</nord-badge>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </nord-card>
      </div>
    `;

    // Filter clicks
    container.querySelectorAll(".nr-billing-filter").forEach((btn) => {
      btn.onclick = () => {
        s.billingState.filter = btn.getAttribute("data-filter");
        updateOSState((draft) => {
          draft.billingState = s.billingState;
        });
        this.render(container, ctx);
      };
    });

    // Generate 837P Batch
    const genBtn = container.querySelector("#btn-generate-837p");
    if (genBtn) {
      genBtn.onclick = () => {
        alert("Generated ForwardHealth X12 837P Professional Claim Batch:\n\nBatch #BATCH-837P-0425\nTotal Claims: 2\nTotal Value: $1,681.92\nEDI Envelope: ISA*00*...~GS*HC*44910*WIXIX~");
      };
    }

    // Simulate 999
    const simBtn = container.querySelector("#btn-simulate-999");
    if (simBtn) {
      simBtn.onclick = () => {
        alert("ForwardHealth EDI MMIS Gateway Response:\n\n999 Functional Acknowledgment: 100% ACCEPTED\nAK901 = A (Accepted, Zero Syntax Errors)\nTransactions Processed: 4");
      };
    }
  },
};
