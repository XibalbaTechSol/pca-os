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

const nowTime = () =>
  new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

const money = (c) => parseFloat(String(c.amount).replace(/[$,]/g, "")) || 0;

export default {
  id: "billing",
  tabId: "billing",
  label: "LTC Claims Billing",
  shortLabel: "837P batches, 999 EDI & Day-61 recoupments",
  icon: "dollar",
  badge: "Claims",
  category: "Operations & Compliance",
  render(container, ctx = {}) {
    // Safe-persist pattern: mutate a local snapshot, then copy it back inside
    // updateOSState so changes actually survive to localStorage.
    let s = getOSState();
    if (!s.billingState) {
      updateOSState((d) => {
        d.billingState = { claims: [...DEFAULT_CLAIMS], filter: "All", ediLog: [] };
      });
      s = getOSState();
    }
    if (!s.billingState.ediLog) s.billingState.ediLog = [];

    const { claims, filter, ediLog } = s.billingState;
    const filtered =
      filter === "All"
        ? claims
        : claims.filter((c) => c.status.toLowerCase().includes(filter.toLowerCase()));

    const totalBilled = claims.reduce((acc, c) => acc + money(c), 0);
    const heldClaims = claims.filter((c) => c.statusVariant === "danger");
    const heldAmount = heldClaims.reduce((acc, c) => acc + money(c), 0);
    // Day-61 recoupment watch: T1019 units billed toward the 60-day RN
    // supervisory window face recoupment. Flag anything aging >= 50 days that
    // has not been rescued; >= 60 is already in MMIS lockout.
    const day61 = claims
      .filter((c) => c.daysAging >= 50 && !/rescued/i.test(c.status))
      .sort((a, b) => b.daysAging - a.daysAging);
    const readyCount = claims.filter((c) => /ready to transmit/i.test(c.status)).length;
    const pendingCount = claims.filter((c) => /999 pending/i.test(c.status)).length;

    const persistAndRender = () => {
      updateOSState((d) => {
        d.billingState = s.billingState;
      });
      this.render(container, ctx);
    };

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
                ${icon("spark")}&nbsp;Generate 837P EDI Batch${readyCount ? ` (${readyCount})` : ""}
              </nord-button>
              <nord-button size="s" variant="plain" id="btn-simulate-999">
                ${icon("refresh")}&nbsp;Fetch 999 Acknowledgments${pendingCount ? ` (${pendingCount})` : ""}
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
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord11,#bf616a)">$${heldAmount.toFixed(2)} (${heldClaims.length} Claim${heldClaims.length === 1 ? "" : "s"})</div>
            </div>
            <div>
              <span style="font-size:.66rem;font-weight:700;color:var(--nord3,#4c566a);text-transform:uppercase">Trading Partner ID</span>
              <div class="tnum" style="font-size:1.1rem;font-weight:700;color:var(--nord10,#5e81ac)">#44910 (WIXIX)</div>
            </div>
          </div>
        </nord-card>

        ${
          day61.length
            ? `
        <!-- Day-61 Recoupment Watch -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord11,#bf616a)">
          <div class="row between" style="flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <span class="chip danger">⚠ Day-61 Recoupment Watch (${day61.length})</span>
            <span class="muted" style="font-size:.72rem;max-width:520px">
              T1019 units aging past the 60-day RN supervisory window face MMIS face-audit recoupment. Rescue resubmits a corrected 837P before lockout.
            </span>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${day61
              .map(
                (c) => `
              <div class="row between" style="flex-wrap:wrap;gap:8px;padding:9px 11px;border:1px solid var(--nord5,#e5e9f0);border-radius:7px;background:var(--nord6,#eceff4)">
                <div style="min-width:0">
                  <strong class="tnum" style="color:var(--nord10,#5e81ac)">${c.id}</strong> · ${c.client}
                  <div class="muted" style="font-size:.7rem">${c.amount} · aging ${c.daysAging} days · ${c.batch}</div>
                </div>
                <nord-button size="s" variant="primary" class="nr-rescue" data-id="${c.id}">
                  ${icon("spark")}&nbsp;Rescue &amp; Resubmit
                </nord-button>
              </div>`
              )
              .join("")}
          </div>
        </nord-card>`
            : ""
        }

        <!-- Claims Table Card -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
          <div class="row between" style="margin-bottom:12px;flex-wrap:wrap;gap:8px">
            <span class="badge-ai">${icon("doc")} Electronic Claims Ledger (${claims.length} Batched Claims)</span>
            <div class="row" style="gap:6px;flex-wrap:wrap">
              ${["All", "Ready", "Pending", "Accepted", "Watch"]
                .map(
                  (f) => `
                <button type="button" class="nr-billing-filter" data-filter="${f}" style="padding:4px 10px;border-radius:6px;font-size:.72rem;font-weight:600;border:1px solid ${filter === f ? "var(--nord10,#5e81ac)" : "var(--nord4,#d8dee9)"};background:${filter === f ? "var(--nord10,#5e81ac)" : "#ffffff"};color:${filter === f ? "#ffffff" : "var(--nord0,#2e3440)"};cursor:pointer">
                  ${f}
                </button>
              `
                )
                .join("")}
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
                ${
                  filtered.length
                    ? filtered
                        .map(
                          (c) => `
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
                `
                        )
                        .join("")
                    : `<tr><td colspan="6" class="muted" style="padding:16px 10px;text-align:center">No claims match the “${filter}” filter.</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </nord-card>

        <!-- EDI Transmission Log -->
        <nord-card padding="m" style="background:#ffffff;border:1px solid var(--nord4,#d8dee9)">
          <span class="badge-ai">${icon("spark")} EDI Transmission Log · this session</span>
          <div style="margin-top:10px;display:flex;flex-direction:column;gap:6px;font-size:.73rem">
            ${
              ediLog.length
                ? ediLog
                    .slice()
                    .reverse()
                    .map(
                      (e) => `
              <div class="row" style="gap:8px;align-items:flex-start">
                <span class="chip ${e.kind === "999" ? "success" : e.kind === "837P" ? "info" : "highlight"}">${e.kind}</span>
                <div><span class="tnum muted">${e.ts}</span> — ${e.text}</div>
              </div>`
                    )
                    .join("")
                : `<div class="muted">No EDI batches transmitted this session. Use “Generate 837P EDI Batch”, then “Fetch 999 Acknowledgments”.</div>`
            }
          </div>
        </nord-card>
      </div>
    `;

    // Filter clicks
    container.querySelectorAll(".nr-billing-filter").forEach((btn) => {
      btn.onclick = () => {
        s.billingState.filter = btn.getAttribute("data-filter");
        persistAndRender();
      };
    });

    // Generate 837P Batch: transmit every "Ready to Transmit" claim, move it to
    // "999 Pending", and append an EDI log line. No modal dialogs.
    const genBtn = container.querySelector("#btn-generate-837p");
    if (genBtn) {
      genBtn.onclick = () => {
        const ready = s.billingState.claims.filter((c) => /ready to transmit/i.test(c.status));
        const batchNo = 25 + s.billingState.ediLog.filter((e) => e.kind === "837P").length;
        const batch = `BATCH-837P-04${batchNo}`;
        const ts = nowTime();
        if (ready.length) {
          const total = ready.reduce((a, c) => a + money(c), 0);
          ready.forEach((c) => {
            c.status = "Transmitted · 999 Pending";
            c.statusVariant = "info";
            c.batch = batch;
          });
          s.billingState.ediLog.push({
            ts,
            kind: "837P",
            text: `${batch} · ${ready.length} claim${ready.length === 1 ? "" : "s"} · $${total.toFixed(2)} transmitted to ForwardHealth MMIS (ISA*00*…~GS*HC*44910*WIXIX~)`,
          });
        } else {
          s.billingState.ediLog.push({
            ts,
            kind: "837P",
            text: "No claims in “Ready to Transmit” — nothing to batch.",
          });
        }
        persistAndRender();
      };
    }

    // Fetch 999: acknowledge every claim currently awaiting a 999.
    const simBtn = container.querySelector("#btn-simulate-999");
    if (simBtn) {
      simBtn.onclick = () => {
        const pend = s.billingState.claims.filter((c) => /999 pending/i.test(c.status));
        const ts = nowTime();
        if (pend.length) {
          pend.forEach((c) => {
            c.status = "999 Accepted";
            c.statusVariant = "success";
          });
          s.billingState.ediLog.push({
            ts,
            kind: "999",
            text: `AK901=A · ${pend.length} claim${pend.length === 1 ? "" : "s"} accepted, zero syntax errors (999 Functional Acknowledgment)`,
          });
        } else {
          s.billingState.ediLog.push({
            ts,
            kind: "999",
            text: "No claims awaiting a 999 acknowledgment.",
          });
        }
        persistAndRender();
      };
    }

    // Day-61 Rescue: resubmit a corrected 837P before MMIS lockout.
    container.querySelectorAll(".nr-rescue").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-id");
        const c = s.billingState.claims.find((x) => x.id === id);
        if (!c) return;
        const rNo = 25 + s.billingState.ediLog.filter((e) => e.kind === "837P").length;
        c.status = "Rescued · Resubmitted";
        c.statusVariant = "highlight";
        c.daysAging = 2;
        c.batch = `BATCH-837P-04${rNo}R`;
        s.billingState.ediLog.push({
          ts: nowTime(),
          kind: "837P",
          text: `${id} rescued before Day-61 lockout and resubmitted to MMIS as ${c.batch}.`,
        });
        persistAndRender();
      });
    });
  },
};
