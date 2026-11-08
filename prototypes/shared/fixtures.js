/* Shared fixture dataset — the spine of all four apps.
 * One visit/claim rendered here must stay identical across apps. */

export const agency = {
  name: "Lakeshore Health Services",
  npi: "1831492057",
  census: 142,
  cleanClaimRate: 0.971,
  paBurnPct: 0.68,
  overdue60dClocks: 7,
  arAgingTotal: 184230,
};

export const clients = [
  { id: "c-ellie", name: "Eleanor Jenkins", dob: "1943-02-11", acuity: "moderate",
    program: "Title XIX PCS", bucket: "active" },
  { id: "c-arthur", name: "Arthur Kowalski", dob: "1938-07-29", acuity: "high",
    weeklyHours: 40, program: "Title XIX PCS 40h/wk", bucket: "active" },
  { id: "c-maria", name: "Maria Delgado", dob: "1951-05-03", acuity: "moderate",
    program: "Title XIX PCS", bucket: "active" },
  { id: "c-sam", name: "Samuel Boateng", dob: "1946-11-20", acuity: "low",
    program: "Title XIX PCS", bucket: "active" },
];

export const workers = [
  { id: "w-dana", name: "Dana Whitfield", role: "PCW", proximityMi: 1.2,
    credentialStatus: "cleared", competencyStatus: "current" },
  { id: "w-leon", name: "Leon Portis", role: "PCW", proximityMi: 3.8,
    credentialStatus: "cleared", competencyStatus: "due-14d" },
  { id: "w-rachelrn", name: "Patricia Nolan, RN", role: "RN", proximityMi: 0,
    credentialStatus: "cleared", competencyStatus: "supervisor" },
];

export const visits = [
  { id: "v-arthur-1000", clientId: "c-arthur", workerId: "w-dana",
    start: "2026-11-08T10:00", end: "2026-11-08T13:00",
    evv: { clockIn: "10:03", clockOut: null, geofenceFt: 64, t1019Units: 8 },
    adls: ["Bathing", "Dressing", "Ambulation", "Meal prep"],
    status: "in-progress", flag: "geofence-deviation" },
  { id: "v-ellie-0900", clientId: "c-ellie", workerId: "w-leon",
    start: "2026-11-08T09:00", end: "2026-11-08T11:00",
    evv: { clockIn: "09:01", clockOut: "11:02", geofenceFt: 12, t1019Units: 8 },
    adls: ["Grooming", "Toileting", "Transfer"],
    status: "verified", flag: null },
  { id: "v-ellie-super", clientId: "c-ellie", workerId: "w-rachelrn",
    start: "2026-11-08T14:00", end: "2026-11-08T15:00",
    evv: { clockIn: null, clockOut: null, geofenceFt: 0, t1019Units: 0 },
    adls: [], status: "scheduled", flag: "60-day-supervisory" },
];

export const authorizations = [
  { id: "pa-arthur", clientId: "c-arthur", form: "PA-RF F-11018",
    expires: "2026-11-09", daysLeft: 1, state: "crit" },        // day-61 lockout case
  { id: "cms-ellie", clientId: "c-ellie", form: "CMS-485",
    expires: "2026-11-21", daysLeft: 13, state: "warn" },
  { id: "pa-maria", clientId: "c-maria", form: "PA-RF F-11018",
    expires: "2027-01-30", daysLeft: 83, state: "ok" },
];

export const claims = [
  { id: "837p-arthur", clientId: "c-arthur", lines: 12, total: 2856.00,
    p837Status: "held", ack999: "pending", arAgeDays: 61, note: "day-61 recoupment risk" },
  { id: "837p-ellie", clientId: "c-ellie", lines: 8, total: 1420.00,
    p837Status: "accepted", ack999: "AA", arAgeDays: 9, note: null },
  { id: "837p-sam", clientId: "c-sam", lines: 6, total: 980.00,
    p837Status: "batched", ack999: "pending", arAgeDays: 2, note: null },
];

/* helpers used across apps so names/values never drift */
export const byId = (arr, id) => arr.find((x) => x.id === id);
export const clientName = (id) => (byId(clients, id) || {}).name || id;
export const workerName = (id) => (byId(workers, id) || {}).name || id;
export const money = (n) =>
  "$" + (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
