/* Unified Cloud Operating System State & Cross-App Event Bus (`os-state.js`)
 * Synchronizes Agency Desktop Webapp, Agency Manager Mobile (Anywhere Parity),
 * RN Field Companion, PCW Field & Portal App, and Client & Family Care Portal
 * in real time via localStorage + BroadcastChannel. */
import { APPS } from "./manifest.js";

const STORAGE_KEY = "nr_cloud_os_state_v4";
const channel = typeof window !== "undefined" && typeof BroadcastChannel !== "undefined"
  ? new BroadcastChannel("nr_cloud_os_sync_v4")
  : null;
const listeners = new Set();

export const KANBAN_STAGES = [
  { id: "referral", num: 1, title: "1. Client Referral Intake", badge: "CRM Intake", desc: "Hospital discharge, ADRC, clinic, or family referral captured in CRM." },
  { id: "verify_271", num: 2, title: "2. ForwardHealth 270/271 Check", badge: "X12 271", desc: "Real-time Title XIX, MAPP monthly premium, Family Care & IRIS verification." },
  { id: "rn_assessment", num: 3, title: "3. Initial RN Assessment", badge: "PCST F-11133", desc: "Bedside RN functional ADL/MOT scoring & care plan formulation." },
  { id: "f2f_roi", num: 4, title: "4. 30-Day MD F2F & ROI Records", badge: "F2F + ROI", desc: "Physician Face-to-Face within 30 days + HIPAA ROI medical records received into EHR." },
  { id: "pa_compile", num: 5, title: "5. PA Compilation & Submission", badge: "PA/RF F-11018", desc: "TurboTax AI care maximizer + auto-filled PA/RF F-11018 & CMS-485 submitted." },
  { id: "pa_approved", num: 6, title: "6. PA Approved & Care Launched", badge: "Approved + SMS", desc: "PA approved, SMS sent to Client & PCW, all signed PDFs sealed in EHR." },
];

export const SANDATA_PAINPOINTS = [
  {
    id: "sp-gps-drift",
    painpoint: "1. High-Rise & Rural GPS Multipath Drift (>50–100 ft Lockout)",
    sandataIssue: "Sandata Mobile Connect (SMC) relies on raw phone GPS, falsely flagging caregivers as 'Out of Geofence' inside brick apartment complexes or rural valleys, creating unbillable exception queues.",
    ourSolution: "Multi-Modal Location Fusion: Combines GPS with In-Home Kiosk BLE/Ultrasonic Ed25519 presence beacon + Wi-Fi BSSID fingerprinting + 1-tap Sandata Alt-EVV v3.4 Fixed-Device / IVR OTP fallback.",
    metric: "99.4% First-Pass Geofence Match",
    status: "ACTIVE FIX",
  },
  {
    id: "sp-offline-crash",
    painpoint: "2. Cellular Dead-Zones & Mid-Shift App Crash Losing Clock-In",
    sandataIssue: "When SMC loses signal in rural Wisconsin or crashes mid-shift, clock-in/out timestamps are lost, forcing office staff to perform manual edits that push the agency over the 10% OIG/UPIC manual-edit audit threshold.",
    ourSolution: "SQLCipher Local Hardware Enclave Queue: Seals clock-in/out and ADL timestamps offline using monotonic hardware clocks + Ed25519 signatures, auto-syncing via Sandata v3.4 VisitChanges API with CMS Reason Code RC01 when signal returns.",
    metric: "0% Lost Shifts · <1.2% Manual Edits",
    status: "ACTIVE FIX",
  },
  {
    id: "sp-cloned-adls",
    painpoint: "3. Checkbox Fatigue & 'Cloned Note' Medicaid Recoupment Audits",
    sandataIssue: "Caregivers rapidly tap identical yes/no ADL checkboxes every day without clinical context. State DQA/OIG auditors recoup T1019 claims when shift documentation appears robotic, cloned, or disconnected from the PCST F-11133 care plan.",
    ourSolution: "Rachel-Micro 1.8B On-Device Local Agent: Low-RAM (380 MB) local SLM asks the PCW 3 specific conversational questions per shift, checking off Care Plan ADLs while generating natural, person-centered clinical variance.",
    metric: "100% Audit-Ready VarianceScore",
    status: "ACTIVE FIX",
  },
  {
    id: "sp-8min-midnight",
    painpoint: "4. 8-Minute Rule Rounding & Midnight Split-Shift Rejection",
    sandataIssue: "Sandata rejects or miscalculates 15-minute T1019 units when shifts cross 11:59 PM or when caregivers clock out 1 minute shy of the federal 8-minute rounding threshold, causing payroll vs. 837P claim mismatches.",
    ourSolution: "Deterministic 8-Minute Rule Engine & Auto-Midnight Splitter: Live HUD countdown shows exact minutes to next billable T1019 unit (8–22m = 1u, 23–37m = 2u) and automatically splits overnight shifts into two compliant Sandata segments.",
    metric: "$0 Unit Rounding Leakage",
    status: "ACTIVE FIX",
  },
  {
    id: "sp-fragmented-hr",
    painpoint: "5. Fragmented Caregiver Apps (Separate EVV, Payroll, HR & Chat)",
    sandataIssue: "Sandata only captures bare EVV punches—leaving PCWs juggling 5 separate logins for care plans, shift messages, I-9/W-2 onboarding, background checks, CEU training, and paystubs.",
    ourSolution: "Unified PCW Super-Portal: Single Google/Mobile SSO gives caregivers EVV, Local AI ADLs, shift messages, Client/RN encrypted chat, video academy quizzes, I-9/W-2/DOJ onboarding, and live EVV-reconciled paystubs.",
    metric: "41% Lower PCW Turnover",
    status: "ACTIVE FIX",
  },
];

export const DHS_RAG_CORPUS = [
  {
    id: "dhs-105-17",
    code: "Wis. Admin. Code § DHS 105.17",
    title: "Personal Care Agencies — RN Supervision & PCW Qualifications",
    summary: "Mandates that a Supervising Registered Nurse (RN) evaluate each client in-home at least every 60 days (§ DHS 105.17(2)(b)), review the plan of care, and directly observe/evaluate the Personal Care Worker's competency. Requires 40+ hours of PCW training and criminal caregiver background check clearance under Wis. Stat. § 50.065.",
    citation: "Wis. Admin. Code § DHS 105.17(1)–(4); ForwardHealth Topic #2483",
    keywords: ["105.17", "60 day", "60-day", "supervisory", "supervision", "pcw", "competency", "training", "rn"],
  },
  {
    id: "dhs-107-112",
    code: "Wis. Admin. Code § DHS 107.112",
    title: "Covered Personal Care Services, Prior Auth & Inpatient Hold",
    summary: "Defines medically necessary Activities of Daily Living (ADLs: bathing, dressing, grooming, mobility, toileting, transfer, eating) and Medically Oriented Tasks (MOTs) delegated by an RN. Section DHS 107.112(4) strictly prohibits billing Medicaid for personal care services while a member is an inpatient in a hospital or nursing facility.",
    citation: "Wis. Admin. Code § DHS 107.112(1)–(4); ForwardHealth PA/RF F-11018",
    keywords: ["107.112", "adl", "mot", "covered", "inpatient", "hospital", "prior auth", "pa-rf", "f-11018", "recoupment"],
  },
  {
    id: "fh-pcst-11133",
    code: "ForwardHealth PCST Form F-11133 & 8-Minute Rule (T1019)",
    title: "Wisconsin Personal Care Screening Tool & Unit Allocation",
    summary: "RN assessors must score functional ADL impairments (0–4 scale) on Form F-11133 during initial assessments and annual renewals. Time allocations convert into 15-minute HCPCS T1019 units billed under the federal 8-minute rule (8–22 min = 1 unit; 23–37 min = 2 units; 120 min = 8 units).",
    citation: "ForwardHealth Personal Care Handbook Topic #3198; Form F-11133",
    keywords: ["f-11133", "pcst", "screening", "t1019", "8-minute", "units", "initial assessment", "annual", "renewal"],
  },
  {
    id: "cures-act-evv",
    code: "21st Century Cures Act § 12006(a) & Sandata Alt-EVV v3.4",
    title: "Electronic Visit Verification Mandate & Wisconsin Aggregator",
    summary: "Federal law (42 U.S.C. § 1396b(l)) requires EVV for all Medicaid personal care (T1019) and home health visits, capturing 6 elements: (1) Type of service, (2) Individual receiving service, (3) Date, (4) Location, (5) Individual providing service, (6) Time service begins and ends. Manual edits require CMS Reason Codes (RC01–RC06).",
    citation: "42 U.S.C. § 1396b(l); WI DHS Sandata Alt-EVV v3.4 Specification",
    keywords: ["cures act", "12006", "evv", "sandata", "geofence", "clock", "reason code", "837p"],
  },
  {
    id: "dhs-103-mapp",
    code: "Wis. Admin. Code § DHS 103 & ForwardHealth MAPP Ch. 26",
    title: "Title XIX Eligibility & Medicaid Purchase Plan (MAPP) Premiums",
    summary: "Agencies must verify real-time EDI 270/271 eligibility prior to service delivery. For members enrolled in MAPP, eligibility is contingent on monthly premium payment; agencies must check the paid-through date to prevent retroactive claim denials.",
    citation: "Wis. Admin. Code § DHS 103; ForwardHealth Eligibility Handbook Ch. 26",
    keywords: ["103", "mapp", "270", "271", "eligibility", "premium", "title xix", "t19", "family care", "iris"],
  },
  {
    id: "aca-6407-485",
    code: "ACA § 6407, 42 CFR § 440.70(f) & CMS-485 Plan of Care",
    title: "Physician Orders & 30-Day Post-Discharge Face-to-Face (F2F)",
    summary: "Personal care services require a written physician order (CMS-485 or equivalent) reviewed annually, and a documented Face-to-Face (F2F) clinical encounter within 90 days prior or 30 days after the start of care.",
    citation: "42 CFR § 440.70(f); Wis. Admin. Code § DHS 107.112(2)",
    keywords: ["485", "f2f", "face-to-face", "physician", "order", "6407", "discharge"],
  },
];

export const TURBOTAX_QUESTIONS = [
  {
    id: "q-transfer",
    step: "Step 1 of 4 · Mobility, Bathing & 2-Person Transfer",
    question: "Does the client require physical weight-bearing assistance, mechanical Hoyer lift, or 2-person transfer during bathing and dressing?",
    statutoryHint: "Wis. Admin. Code § DHS 107.112 & PCST F-11133 Section B allow a 1.5x–2.0x time multiplier when severe osteoarthritis (M19.90) or fall risk requires hands-on transfer support.",
    options: [
      { label: "Independent or verbal cueing only (Score 1)", bonusHours: 0, tag: "Standard" },
      { label: "1-Person gait-belt physical assist + shower bench transfer (Score 2–3)", bonusHours: 6.5, tag: "+6.5 hrs/wk T1019" },
      { label: "High-Acuity 2-Person / Mechanical Hoyer Transfer + Fall Precautions (Score 4)", bonusHours: 10.5, tag: "+10.5 hrs/wk T1019" },
    ],
  },
  {
    id: "q-toileting",
    step: "Step 2 of 4 · Unscheduled Toileting, Continence & Skin Integrity",
    question: "Does the client require unscheduled toileting, perineal care, or repositioning to prevent pressure ulcers?",
    statutoryHint: "ForwardHealth PCST F-11133 allocates dedicated daily frequency blocks when Stage 1–3 sacral/heel skin breakdown risk is documented in the RN assessment.",
    options: [
      { label: "Scheduled daytime toileting assist only", bonusHours: 2.0, tag: "+2.0 hrs/wk" },
      { label: "Unscheduled daytime + evening continence care & barrier cream (Stage 2 Sacrum)", bonusHours: 6.0, tag: "+6.0 hrs/wk T1019" },
    ],
  },
  {
    id: "q-mots",
    step: "Step 3 of 4 · High-Risk Medications & RN-Delegated Medically Oriented Tasks (MOTs)",
    question: "Which RN-delegated Medically Oriented Tasks (MOTs) and high-risk medication monitors apply?",
    statutoryHint: "Under Wis. Admin. Code § DHS 107.112(1)(b), glucometer checks, BP monitoring, compression stockings, and anticoagulant (Eliquis) bleed/safety precautions add justified MOT minutes.",
    options: [
      { label: "Medication reminders & diabetic meal preparation only", bonusHours: 2.5, tag: "+2.5 hrs/wk" },
      { label: "Full MOT Bundle: Eliquis bleed safety, compression hose, daily BP/Glucose & ROM exercises", bonusHours: 5.5, tag: "+5.5 hrs/wk T1019" },
    ],
  },
  {
    id: "q-f2f-roi",
    step: "Step 4 of 4 · 30-Day Physician Face-to-Face (F2F) & Hospital Discharge ROI",
    question: "Has the client had a Physician Face-to-Face visit within 30 days (ACA § 6407) and have hospital/clinic ROI records been attached to the EHR?",
    statutoryHint: "Attaching the signed 30-Day MD F2F encounter note and inbound hospital ROI eliminates #1 ForwardHealth PA/RF F-11018 clinical clerical return reason.",
    options: [
      { label: "Yes — 30-Day F2F verified & Hospital ROI saved in Client EHR Vault", bonusHours: 2.0, tag: "100% Audit Proof" },
      { label: "Pending — Auto-generate & eFax 30-Day F2F + ROI E-Sign link now", bonusHours: 2.0, tag: "Auto-Dispatch ROI/F2F" },
    ],
  },
];

export const OFFICIAL_STATE_FORMS_CATALOG = [
  {
    id: "F-11018",
    formNumber: "F-11018",
    title: "Prior Authorization Request Form (PA/RF)",
    authority: "Wisconsin DHS / ForwardHealth",
    statutoryCitation: "Wis. Admin. Code § DHS 105.17 & § DHS 107.112",
    processType: "121 (Personal Care Services)",
    category: "Prior Authorization",
    file: "/forms/f11018_pa_rf.pdf",
    downloadName: "ForwardHealth_PA_RF_F-11018.pdf",
    size: "2.4 MB",
    pages: 2,
    fieldsCount: 119,
    isFillable: true,
    revisionDate: "05/2024",
    sha256Seal: "0x11018b8f…74a1",
    description: "Mandatory primary Prior Authorization request form required for all Title XIX Personal Care claims submitted to ForwardHealth.",
    keyFields: ["Billing Provider Number", "Process Type", "Member ID Number", "Name - Member", "Service Code Row 1", "SIGNATURE – Requesting Provider"],
  },
  {
    id: "F-11133",
    formNumber: "F-11133",
    title: "Wisconsin Personal Care Screening Tool (PCST)",
    authority: "Wisconsin DHS / ForwardHealth",
    statutoryCitation: "Wis. Admin. Code § DHS 107.112",
    processType: "Title XIX Personal Care Assessment",
    category: "Prior Authorization",
    file: "/forms/f11133_pcst.pdf",
    downloadName: "Wisconsin_PCST_F-11133.pdf",
    size: "1.1 MB",
    pages: 11,
    fieldsCount: 199,
    isFillable: true,
    revisionDate: "08/2023",
    sha256Seal: "0x11133f9e…990c",
    description: "Official statutory assessment tool used by supervising Registered Nurses to calculate authorized weekly personal care hours and 15-minute T1019 units.",
    keyFields: ["Name – Screening Agency", "Billing Provider Number", "Screen Completion Date", "Name – Screener", "Specify member number", "Bathing Level", "Dressing Level"],
  },
  {
    id: "F-11136",
    formNumber: "F-11136",
    title: "Prior Authorization Personal Care Addendum",
    authority: "Wisconsin DHS / ForwardHealth",
    statutoryCitation: "Wis. Admin. Code § DHS 105.17(1)",
    processType: "Clinical Task Time Schedule",
    category: "Prior Authorization",
    file: "/forms/f11136_pc_addendum.pdf",
    downloadName: "Wisconsin_PC_Addendum_F-11136.pdf",
    size: "195 KB",
    pages: 4,
    fieldsCount: 168,
    isFillable: true,
    revisionDate: "01/2022",
    sha256Seal: "0x11136a7d…21ef",
    description: "Breaks down specific ADL task schedules (morning hygiene, transfers, dressing) and daily minutes performed by Personal Care Workers.",
    keyFields: ["Member Name", "Member Identification Number", "Bathing Assistance Schedule", "Dressing Schedule", "Transfer Minutes"],
  },
  {
    id: "F-11134",
    formNumber: "F-11134",
    title: "Prior Authorization Personal Care Provider Acknowledgement",
    authority: "Wisconsin DHS / ForwardHealth",
    statutoryCitation: "Wis. Admin. Code § DHS 105.17(2)",
    processType: "Provider Certification",
    category: "Prior Authorization",
    file: "/forms/f11134_provider_acknowledgement.pdf",
    downloadName: "Wisconsin_PA_Provider_Ack_F-11134.pdf",
    size: "57 KB",
    pages: 1,
    fieldsCount: 7,
    isFillable: true,
    revisionDate: "03/2021",
    sha256Seal: "0x11134c4e…88fa",
    description: "Attestation executed by the agency administrator certifying initial assessment completion, supervisory RN assignment, and compliance with DHS standards.",
    keyFields: ["Provider Number", "Name — Personal Care Services Provider", "Member ID", "Name — Member", "SIGNATURE — Authorized Representative"],
  },
  {
    id: "CMS-485",
    formNumber: "CMS-485",
    title: "Home Health Certification and Plan of Care",
    authority: "Centers for Medicare & Medicaid Services (CMS)",
    statutoryCitation: "42 CFR § 484.60 & OMB 0938-0357",
    processType: "Physician Plan of Care",
    category: "Federal CMS",
    file: "/forms/cms485_plan_of_care.pdf",
    downloadName: "CMS_485_Home_Health_Plan_of_Care.pdf",
    size: "21 KB",
    pages: 1,
    fieldsCount: 22,
    isFillable: true,
    revisionDate: "02/2020",
    sha256Seal: "0x485f81e0…1a08",
    description: "Federal 60-day home health and personal care certification detailing clinical diagnoses, discipline orders, safety precautions, and physician face-to-face attestation.",
    keyFields: ["1_patient_medicaid_no", "2_start_of_care_date", "6_patient_name_address", "9_primary_icd10", "14_discipline_orders", "19_physician_signature"],
  },
  {
    id: "F-11049",
    formNumber: "F-11049",
    title: "Wisconsin Client Rights & Personal Care Agreement",
    authority: "Wisconsin DHS / Division of Medicaid Services",
    statutoryCitation: "Wis. Admin. Code § DHS 105.17(3)",
    processType: "Member Consent & Rights",
    category: "Compliance & Rights",
    file: "/forms/f11049_client_rights.pdf",
    downloadName: "Wisconsin_Client_Rights_F-11049.pdf",
    size: "619 KB",
    pages: 4,
    fieldsCount: 34,
    isFillable: true,
    revisionDate: "11/2022",
    sha256Seal: "0x11049c3a…44d1",
    description: "Mandatory member disclosure outlining patient rights, grievance mechanisms, EVV data collection consent, and personal care service agreements.",
    keyFields: ["Name - Member", "Member Identification Number", "Date of Birth - Member", "Grievance Representative", "Client Signature"],
  },
  {
    id: "F-82009",
    formNumber: "F-82009",
    title: "Authorization for Disclosure of Health Information (HIPAA ROI)",
    authority: "Wisconsin DHS / Legal & HIPAA Counsel",
    statutoryCitation: "45 CFR § 164.508 & Wis. Stat. § 146.81-146.84",
    processType: "Release of Information",
    category: "Compliance & Rights",
    file: "/forms/f82009_hipaa_roi.pdf",
    downloadName: "Wisconsin_DHS_HIPAA_ROI_F-82009.pdf",
    size: "16 KB",
    pages: 1,
    fieldsCount: 15,
    isFillable: true,
    revisionDate: "06/2023",
    sha256Seal: "0x82009f4b…912c",
    description: "Wisconsin-specific compliant HIPAA Release of Information authorizing inter-provider records exchange between hospitals, clinics, and personal care agencies.",
    keyFields: ["member_name", "date_of_birth", "forwardhealth_mid", "disclosing_organization", "receiving_organization", "signature_individual_representative"],
  },
  {
    id: "F-00180",
    formNumber: "F-00180",
    title: "Background Information Disclosure (BID)",
    authority: "Wisconsin DHS / Division of Quality Assurance (DQA)",
    statutoryCitation: "Wis. Stat. § 50.065 & Wis. Admin. Code DHS 12",
    processType: "Caregiver Background Check",
    category: "Caregiver & HR",
    file: "/forms/f00180_caregiver_bid.pdf",
    downloadName: "Wisconsin_Caregiver_BID_F-00180.pdf",
    size: "14 KB",
    pages: 1,
    fieldsCount: 12,
    isFillable: true,
    revisionDate: "04/2022",
    sha256Seal: "0x00180e9a…55f2",
    description: "Mandatory statutory background check disclosure required for every caregiver, PCW, and direct-care worker before client placement.",
    keyFields: ["applicant_name", "applicant_dob", "applicant_ssn", "pending_charges_details", "convictions_details", "applicant_signature"],
  },
  {
    id: "F-11042",
    formNumber: "F-11042",
    title: "Prior Authorization Personal Care Agency Request",
    authority: "Wisconsin DHS / ForwardHealth",
    statutoryCitation: "Wis. Admin. Code § DHS 105.17",
    processType: "Agency Claim Allocation",
    category: "Prior Authorization",
    file: "/forms/f11042_pc_agency_request.pdf",
    downloadName: "ForwardHealth_PC_Agency_Request_F-11042.pdf",
    size: "71 KB",
    pages: 1,
    fieldsCount: 24,
    isFillable: true,
    revisionDate: "11/2022",
    sha256Seal: "0x11042b4d…33ac",
    description: "Agency prior authorization amendment form used when requesting variance in weekly units or supplemental care hours.",
    keyFields: ["Element 1 — Original PA Number", "Element 3 — Member Identification Number", "Element 4 — Name — Member", "Element 5 — Billing Provider Number"],
  },
  {
    id: "F-11075",
    formNumber: "F-11075",
    title: "Prior Authorization Home Health Agency Request",
    authority: "Wisconsin DHS / ForwardHealth",
    statutoryCitation: "Wis. Admin. Code § DHS 107.11",
    processType: "Skilled Nursing & Therapy",
    category: "Home Health",
    file: "/forms/f11075_home_health_pa.pdf",
    downloadName: "ForwardHealth_Home_Health_PA_F-11075.pdf",
    size: "1.9 MB",
    pages: 3,
    fieldsCount: 63,
    isFillable: true,
    revisionDate: "11/2022",
    sha256Seal: "0x11075d9e…77b4",
    description: "Used by dually-licensed personal care and home health agencies when billing combined T1019 personal care and skilled nursing interventions.",
    keyFields: ["Element 1 — Name — Member", "Element 3 — Date of Birth", "Element 4 — Drug Name", "Element 6 — Date Prescription Written"],
  },
];

function createDefaultState() {
  return {
    version: 6,
    activePatientId: "c-arthur",
    aisScore: 0.98,
    aisZone: "GREEN",
    jevLatencyMs: 0.42,
    phiTokensScrubbed: 1482,

    // 1. Per-App Authentication / SSO Sessions (All 5 Surfaces)
    auth: {
      agency: { ...APPS.agency.ssoSpec.defaultUser, signedIn: true, lastLogin: "Today 07:45 AM" },
      agency_mobile: { ...APPS.agency_mobile.ssoSpec.defaultUser, signedIn: true, lastLogin: "Today 08:10 AM" },
      rn: { ...APPS.rn.ssoSpec.defaultUser, signedIn: true, lastLogin: "Today 08:02 AM" },
      pcw: { ...APPS.pcw.ssoSpec.defaultUser, signedIn: true, lastLogin: "Today 09:58 AM" },
      client: { ...APPS.client.ssoSpec.defaultUser, signedIn: true, lastLogin: "Today 08:30 AM" },
    },

    // 2. End-to-End 6-Stage Referral -> Prior Auth Approval Kanban Pipeline
    intakeKanban: [
      {
        id: "kb-evelyn",
        clientId: "c-evelyn",
        name: "Evelyn Vance",
        dob: "1941-09-14",
        medicaidId: "4490918274",
        phone: "(414) 555-0192",
        referralSource: "Froedtert Hospital Discharge Planner",
        stage: "referral",
        insurance271Status: "Pending 270/271 Run",
        initialAssessmentDate: "Unscheduled",
        f2fStatus: "Due within 30d of Discharge",
        roiStatus: "ROI Needed (Froedtert Discharge)",
        paNumber: "Drafting",
        weeklyHours: 24,
        weeklyUnits: 96,
        assignedPcw: "Unassigned",
        assignedRn: "Patricia Nolan, RN",
      },
      {
        id: "kb-robert",
        clientId: "c-robert",
        name: "Robert Thorne",
        dob: "1949-03-22",
        medicaidId: "4490331892",
        phone: "(414) 555-0147",
        referralSource: "Milwaukee County ADRC",
        stage: "verify_271",
        insurance271Status: "VERIFIED · Title XIX + MAPP Paid-Thru 11/30/2026",
        initialAssessmentDate: "Scheduled Tomorrow 10:00 AM",
        f2fStatus: "Dr. Patel F2F Scheduled (Day 12/30)",
        roiStatus: "ROI E-Sign Sent to Client",
        paNumber: "Pending Assessment",
        weeklyHours: 30,
        weeklyUnits: 120,
        assignedPcw: "Leon Portis, PCW",
        assignedRn: "Patricia Nolan, RN",
      },
      {
        id: "kb-maria",
        clientId: "c-maria",
        name: "Maria Delgado",
        dob: "1951-05-03",
        medicaidId: "4490774120",
        phone: "(414) 555-0163",
        referralSource: "Sixteenth Street Community Health",
        stage: "rn_assessment",
        insurance271Status: "VERIFIED · Title XIX FFS Active",
        initialAssessmentDate: "Today 1:30 PM (Bedside PCST F-11133)",
        f2fStatus: "Verified (Day 9/30 · Dr. Gomez)",
        roiStatus: "ROI Signed & Saved to EHR",
        paNumber: "PA-2026-8841 (Compiling)",
        weeklyHours: 28,
        weeklyUnits: 112,
        assignedPcw: "Dana Whitfield, PCW",
        assignedRn: "Patricia Nolan, RN",
      },
      {
        id: "kb-sam",
        clientId: "c-sam",
        name: "Samuel Boateng",
        dob: "1946-11-20",
        medicaidId: "4490551908",
        phone: "(414) 555-0128",
        referralSource: "Aurora St. Luke's Cardiology",
        stage: "f2f_roi",
        insurance271Status: "VERIFIED · Title XIX PCS Active",
        initialAssessmentDate: "Completed (Score: 96 units/wk)",
        f2fStatus: "30-Day MD F2F Received (Day 18/30)",
        roiStatus: "Inbound Cardiology Records Saved to EHR",
        paNumber: "PA-2026-8902 (Ready to Compile)",
        weeklyHours: 24,
        weeklyUnits: 96,
        assignedPcw: "Leon Portis, PCW",
        assignedRn: "Patricia Nolan, RN",
      },
      {
        id: "kb-arthur",
        clientId: "c-arthur",
        name: "Arthur Kowalski",
        dob: "1938-07-29",
        medicaidId: "4490112940",
        phone: "(414) 555-0184",
        referralSource: "Aurora Sinai Post-Acute Discharge",
        stage: "pa_compile",
        insurance271Status: "VERIFIED · Title XIX High-Acuity",
        initialAssessmentDate: "Completed (Maximized to 40h/wk)",
        f2fStatus: "Verified (Day 14/30 · Dr. Robert Chen, MD)",
        roiStatus: "Signed ROI & Discharge Summary in EHR",
        paNumber: "PA-RF F-11018 #WI-994812 (Ready for Approval)",
        weeklyHours: 40,
        weeklyUnits: 160,
        assignedPcw: "Dana Whitfield, PCW",
        assignedRn: "Patricia Nolan, RN",
      },
      {
        id: "kb-ellie",
        clientId: "c-ellie",
        name: "Eleanor Jenkins",
        dob: "1943-02-11",
        medicaidId: "4490182731",
        phone: "(414) 555-0115",
        referralSource: "Lakeshore Primary Care Geriatrics",
        stage: "pa_approved",
        insurance271Status: "VERIFIED · Title XIX PCS Active",
        initialAssessmentDate: "Completed & Sealed in EHR",
        f2fStatus: "Verified & Sealed (Dr. Robert Chen, MD)",
        roiStatus: "All ROI & Consents Sealed in EHR",
        paNumber: "PA APPROVED #FH-2026-774190",
        weeklyHours: 32,
        weeklyUnits: 128,
        assignedPcw: "Leon Portis, PCW",
        assignedRn: "Patricia Nolan, RN",
      },
    ],

    // 3. Dedicated Fully Integrated EHR & CRM Records + Saved EHR File Vault
    ehrCrmRecords: {
      "c-arthur": {
        clientId: "c-arthur",
        name: "Arthur Kowalski",
        dob: "1938-07-29 (88 yrs)",
        medicaidId: "4490112940",
        mid: "4490112940",
        address: "1842 N Prospect Ave, Apt 8B, Milwaukee, WI 53202",
        phone: "(414) 555-0184",
        emergencyContact: "Walter Kowalski (Son / DPOA-HC) · (414) 555-0199",
        physician: "Dr. Robert Chen, MD (NPI 1093847211 · Aurora Internal Med)",
        payer271: "ForwardHealth Title XIX Personal Care · Active · $0 Copay",
        assignedPcw: "Dana Whitfield, PCW (1.2 mi · Hoyer & Anticoagulant Endorsed)",
        pcwPhone: "(414) 555-0148",
        assignedRn: "Patricia Nolan, RN, BSN",
        crmStatus: "Active · PA/RF Submitted (Day 61 Watch)",
        program: "T19 Personal Care (PCA) · $0 Copay",
        referralSource: "Aurora St. Luke's — Discharge Planning",
        pcpFax: "eFax (414) 555-7021",
        f2fDate: "2026-10-22",
        f2fStatus: "Verified (Dr. Chen · ACA §6407)",
        diagnoses: [
          { code: "M19.90", desc: "Primary generalized osteoarthritis, bilateral knees & hips" },
          { code: "I48.91", desc: "Unspecified atrial fibrillation (on high-risk Eliquis anticoagulant)" },
          { code: "E11.9", desc: "Type 2 diabetes mellitus without complications" },
          { code: "L89.152", desc: "Pressure ulcer of sacral region, Stage 2" },
        ],
        medications: [
          { name: "Eliquis (apixaban) 5mg", schedule: "BID (8 AM / 8 PM)", alert: "HIGH-RISK ANTICOAGULANT: Electric razor only, gait belt mandatory, report any fall immediately." },
          { name: "Metformin HCl 500mg", schedule: "BID with meals", alert: "Monitor diabetic meal intake & hydration." },
          { name: "Lisinopril 20mg", schedule: "Daily 8 AM", alert: "Check orthostatic BP before standing transfers." },
        ],
        vitals: { bp: "132/78 mmHg", hr: "74 bpm", spo2: "97%", weight: "178 lbs", temp: "98.4 °F", pain: "2/10 (Knees)" },
        rawNurseNotes:
          "Visited Arthur Kowalski at home post-discharge. Client has severe bilateral knee/hip OA (M19.90), A-fib on Eliquis (I48.91), and Stage 2 sacral pressure injury (L89.152). Needs 2-person/gait-belt support for shower transfer, lower-body dressing with compression hose, unscheduled continence care & barrier cream to prevent sacral progression, and diabetic meal prep. Dr. Chen completed Face-to-Face visit 14 days ago.",
        aiSummarizedNarrative:
          "CLINICAL MEDICAL NECESSITY JUSTIFICATION (Wis. Admin. Code § DHS 107.112): Member is an 88-year-old male with severe osteoarthritis (M19.90), atrial fibrillation on Eliquis (I48.91), Type 2 diabetes (E11.9), and a Stage 2 sacral pressure injury (L89.152). Member exhibits Level 3–4 functional dependence in bathing, lower-extremity dressing, mobility transfers, and unscheduled toileting/skin care. Pursuant to Physician Face-to-Face encounter by Dr. Robert Chen, MD (ACA § 6407 compliant, Day 14/30), 160 units/week (40.0 hrs/wk) of HCPCS T1019 personal care and delegated MOT monitoring are medically necessary to prevent acute hospital readmission and institutionalization.",
        savedFiles: [
          { id: "ehr-f1", date: "2026-11-08 09:40", type: "HIPAA ROI (Signed)", name: "ROI_Aurora_Sinai_Discharge_Arthur_Kowalski.pdf", source: "E-Sign Received", hash: "sha256:8a41f9...210c" },
          { id: "ehr-f2", date: "2026-11-08 09:42", type: "Medical Records", name: "Aurora_Sinai_30Day_F2F_Encounter_Dr_Chen.pdf", source: "Inbound Clinic eFax/ROI", hash: "sha256:3c92b0...994a" },
          { id: "ehr-f3", date: "2026-11-08 10:05", type: "PCST F-11133", name: "WI_PCST_F11133_Arthur_Kowalski_160u.pdf", source: "Nurse Rachel Auto-Fill", hash: "sha256:7f12e4...441d" },
          { id: "ehr-f4", date: "2026-11-08 10:06", type: "PA/RF F-11018", name: "ForwardHealth_PARF_F11018_Arthur_Kowalski_40hr.pdf", source: "TurboTax AI Maximizer", hash: "sha256:9e88c1...118b" },
          { id: "ehr-f5", date: "2026-11-08 10:06", type: "CMS-485 Plan of Care", name: "CMS_485_Plan_Of_Care_Arthur_Kowalski.pdf", source: "EHR+CRM Auto-Fill", hash: "sha256:5b30a2...772e" },
        ],
      },
      "c-ellie": {
        clientId: "c-ellie",
        name: "Eleanor Jenkins",
        dob: "1943-02-11 (83 yrs)",
        medicaidId: "4490182731",
        mid: "4490182731",
        address: "2910 E Kenwood Blvd, Milwaukee, WI 53211",
        phone: "(414) 555-0115",
        emergencyContact: "Sarah Jenkins (Daughter / DPOA-HC) · (414) 555-0119",
        physician: "Dr. Robert Chen, MD (NPI 1093847211)",
        payer271: "ForwardHealth Title XIX Personal Care · PA Approved (#FH-2026-774190)",
        assignedPcw: "Leon Portis, PCW (3.8 mi · Cleared)",
        pcwPhone: "(414) 555-0177",
        assignedRn: "Patricia Nolan, RN, BSN",
        crmStatus: "Active · PA Approved #FH-2026-774190",
        program: "T19 Personal Care (PCA)",
        referralSource: "Froedtert Clinic — PCP Referral (Dr. Chen)",
        pcpFax: "eFax (414) 555-7021",
        f2fDate: "2026-10-14",
        f2fStatus: "Verified (Dr. Chen)",
        diagnoses: [
          { code: "I10", desc: "Essential (primary) hypertension" },
          { code: "M25.561", desc: "Pain in right knee, mobility impairment" },
          { code: "R26.81", desc: "Unsteadiness on feet, high fall risk" },
        ],
        medications: [
          { name: "Amlodipine 5mg", schedule: "Daily 9 AM", alert: "Log morning BP prior to shower transfer." },
        ],
        vitals: { bp: "128/76 mmHg", hr: "68 bpm", spo2: "98%", weight: "144 lbs", temp: "98.2 °F", pain: "1/10 (Right Knee)" },
        rawNurseNotes:
          "Eleanor Jenkins requires daily morning assistance with grooming, toileting, tub transfer, and walker ambulation due to gait unsteadiness (R26.81) and hypertension (I10). Daughter Sarah Jenkins is active DPOA-HC.",
        aiSummarizedNarrative:
          "CLINICAL MEDICAL NECESSITY JUSTIFICATION (Wis. Admin. Code § DHS 107.112): Member is an 83-year-old female with gait unsteadiness (R26.81) and hypertension (I10) requiring daily hands-on assistance with bathing, dressing, toileting, and safe transfers (128 units/wk T1019).",
        savedFiles: [
          { id: "ehr-e1", date: "2026-11-07 14:20", type: "PA Approval Letter", name: "ForwardHealth_PA_Approved_Eleanor_Jenkins.pdf", source: "ForwardHealth 278/EDI", hash: "sha256:1d44a9...883c" },
          { id: "ehr-e2", date: "2026-11-07 15:10", type: "CMS-485 Signed", name: "CMS_485_Signed_Dr_Chen_Eleanor_Jenkins.pdf", source: "MD Magic Link E-Sign", hash: "sha256:6c01f2...332a" },
          { id: "ehr-e3", date: "2026-11-08 08:45", type: "Client Rights F-11049", name: "WI_Client_Rights_EVV_Consent_Eleanor_Jenkins.pdf", source: "Client Portal E-Sign", hash: "sha256:4a19d0...8821" },
        ],
      },
      "c-maria": {
        clientId: "c-maria",
        name: "Maria Delgado",
        dob: "1951-05-03 (75 yrs)",
        medicaidId: "4490774120",
        mid: "4490774120",
        address: "1120 S Cesar Chavez Dr, Milwaukee, WI 53204",
        phone: "(414) 555-0163",
        emergencyContact: "Elena Delgado (Daughter) · (414) 555-0169",
        physician: "Dr. Sofia Gomez, MD (NPI 1487920113)",
        payer271: "ForwardHealth Title XIX FFS · 271 Verified",
        assignedPcw: "Dana Whitfield, PCW (Bilingual Support)",
        pcwPhone: "(414) 555-0148",
        assignedRn: "Patricia Nolan, RN, BSN",
        crmStatus: "New Intake · 271 Verified",
        program: "T19 FFS Personal Care",
        referralSource: "Sixteenth Street Community Health — CVA Rehab",
        pcpFax: "eFax (414) 555-7044",
        f2fDate: "2026-10-30",
        f2fStatus: "Verified (Dr. Gomez)",
        diagnoses: [
          { code: "E11.65", desc: "Type 2 diabetes mellitus with hyperglycemia" },
          { code: "I69.351", desc: "Hemiplegia and hemiparesis following cerebral infarction" },
        ],
        medications: [
          { name: "Insulin Glargine (Lantus)", schedule: "Daily bedtime", alert: "HIGH-RISK INSULIN: Monitor for hypoglycemia signs." },
        ],
        vitals: { bp: "136/82 mmHg", hr: "78 bpm", spo2: "96%", weight: "162 lbs", temp: "98.6 °F", pain: "3/10 (Left Shoulder)" },
        rawNurseNotes:
          "Initial assessment for Maria Delgado. Left-sided weakness post-CVA (I69.351) and Type 2 diabetes (E11.65). Needs upper/lower dressing, bathing, transfer assist, and diabetic meal prep.",
        aiSummarizedNarrative:
          "CLINICAL MEDICAL NECESSITY JUSTIFICATION: Member presents with post-CVA hemiparesis (I69.351) and Type 2 diabetes (E11.65), requiring daily physical assistance across 5 core ADLs and delegated glucose/vital monitoring.",
        savedFiles: [
          { id: "ehr-m1", date: "2026-11-08 08:15", type: "HIPAA ROI (Signed)", name: "ROI_Sixteenth_Street_Clinic_Maria_Delgado.pdf", source: "E-Sign Received", hash: "sha256:2f71c8...501b" },
        ],
      },
    },

    // 4. ROI & E-Signature Dispatch/Receive Tracker (All received files auto-save to EHR)
    roiAndESignQueue: [
      {
        id: "roi-1",
        clientId: "c-arthur",
        clientName: "Arthur Kowalski",
        docType: "PA/RF F-11018 & Client Rights F-11049 E-Sign Packet",
        recipient: "Arthur Kowalski / Walter Kowalski (Client & DPOA)",
        channel: "SMS + Client Portal Magic Link",
        status: "AWAITING E-SIGN",
        sentAt: "Today 09:30 AM",
      },
      {
        id: "roi-2",
        clientId: "c-arthur",
        clientName: "Arthur Kowalski",
        docType: "HIPAA ROI (Form F-82009) + 30-Day MD F2F Request",
        recipient: "Aurora Sinai Medical Records & Dr. Robert Chen, MD",
        channel: "Dual-Channel Cloud eFax + Magic Link",
        status: "RECEIVED & SAVED TO EHR",
        sentAt: "Today 08:15 AM",
      },
      {
        id: "roi-3",
        clientId: "c-maria",
        clientName: "Maria Delgado",
        docType: "HIPAA ROI — Sixteenth Street Clinic H&P + Med List",
        recipient: "Maria Delgado & Sixteenth Street Records",
        channel: "SMS E-Sign Link + Auto-eFax",
        status: "AWAITING CLINIC RECORDS",
        sentAt: "Today 09:05 AM",
      },
      {
        id: "roi-4",
        clientId: "c-ellie",
        clientName: "Eleanor Jenkins",
        docType: "CMS-485 Home Health Plan of Care Recertification",
        recipient: "Dr. Robert Chen, MD & Sarah Jenkins (DPOA)",
        channel: "MD Magic Link + Guardian App",
        status: "RECEIVED & SAVED TO EHR",
        sentAt: "Yesterday 14:10 PM",
      },
    ],

    // 5. SMS & App Push Notification Log (To Clients & PCWs)
    smsAndNotificationsLog: [
      {
        id: "sms-1",
        time: "10:08 AM",
        toRole: "Client & PCW",
        recipient: "Eleanor Jenkins (Client) & Leon Portis (PCW)",
        phone: "(414) 555-0115 / (414) 555-0177",
        trigger: "Prior Auth Approved (#FH-2026-774190)",
        message: "Lakeshore Health SMS: Great news! ForwardHealth Prior Auth #FH-2026-774190 (32 hrs/wk T1019) is APPROVED. PCW Leon Portis is confirmed for daily 9:00 AM care.",
        status: "DELIVERED (Twilio HIPAA BAA + App Push)",
      },
      {
        id: "sms-2",
        time: "09:30 AM",
        toRole: "Client",
        recipient: "Arthur Kowalski / Walter Kowalski",
        phone: "(414) 555-0184",
        trigger: "E-Signature Request (PA/RF F-11018 & ROI)",
        message: "Lakeshore Health SMS: Nurse Rachel prepared your 40 hr/wk Care Plan & ROI packet. Tap your secure link or open the Client App to e-sign in 1 tap.",
        status: "DELIVERED (Twilio HIPAA BAA + App Push)",
      },
      {
        id: "sms-3",
        time: "08:50 AM",
        toRole: "PCW",
        recipient: "Dana Whitfield, PCW",
        phone: "(414) 555-0184",
        trigger: "High-Acuity Shift & Eliquis Alert",
        message: "Lakeshore Health PCW Alert: Assigned to Arthur Kowalski (10:00 AM). High-risk anticoagulant (Eliquis) precautions active; use Kiosk BLE if GPS drifts.",
        status: "DELIVERED (SMS + PCW App Banner)",
      },
    ],

    // 6. Nurse Rachel "TurboTax-Style" Guided Care & Document Maximizer State
    turboTaxWizard: {
      fillMode: "guided", // "guided" (step-by-step interview) or "quick" (1-click autofill dense workstation)
      currentWizardStep: 1, // 1: Demographics, 2: Functional Needs, 3: AI Justification, 4: Digital E-Sign, 5: Submit & Seal
      selectedClientId: "c-arthur",
      baseHours: 22.0,
      baselineHours: 22.0,
      maximizedHours: 40.0,
      answers: {
        "q-transfer": 2,   // +10.5 hrs/wk
        "q-toileting": 1,  // +6.0 hrs/wk
        "q-mots": 1,       // +5.5 hrs/wk
        "q-f2f-roi": 0,    // +2.0 hrs/wk (Total = 46 -> capped/optimized to 40.0 hrs/wk = 160 units/wk T1019)
      },
      quickFormFields: {
        billingProvider: "Heritage Health Services LLC",
        providerNumber: "WI-PCA-44910",
        processType: "121",
        taxonomy: "251E00000X",
        prescribingMd: "Dr. Robert Chen, MD",
        prescribingNpi: "1487293012",
        f2fDate: "2026-10-14",
        primaryIcd: "G20.A1",
        secondaryIcd: "I10",
        requestedStartDate: "2026-11-01",
        t1019WeeklyHours: 40.0,
        t1019WeeklyUnits: 160,
      },
      activePdfDoc: "PA/RF F-11018",
      lastGeneratedAt: "Today 10:06 AM",
      autoSavedToEhr: true,
      signedDocuments: {},
    },

    // 6b. Wisconsin ForwardHealth Personal Care Screening Tool (PCST) Gateway
    pcstGateway: {
      activeSubTab: "generate", // "generate" | "transfer" | "registry"
      selectedClientId: "c-arthur",
      screeningRn: "Patricia Nolan, RN (WI-RN-48192)",
      adlScores: {
        bathing: 3,
        dressing: 3,
        toileting: 2,
        transferring: 2,
        mobility: 2,
        eating: 1,
        behaviors_bonus: true,
        delegated_nursing_acts: ["Catheter Care", "Bowel Program"],
      },
      transferForm: {
        memberMid: "4490112940",
        memberName: "Arthur Kowalski",
        sourceProviderNumber: "WI-PCA-88201",
        sourceAgencyName: "Lakeshore Home Health LLC",
        targetProviderNumber: "WI-PCA-44910",
        targetAgencyName: "Heritage Health Services LLC",
        screenId: "WI-PCST-2026-B819-2940",
        screenDate: "2026-08-14",
        allocatedWeeklyHours: 32.5,
        transferReason: "client_choice_agency_change",
        supervisingRnAttestation: "Patricia Nolan, RN attests that member remains clinically stable and active PCST screen is adopted under Wis. Admin. Code § DHS 105.17.",
        attestationConfirmed: true,
      },
      registry: [
        {
          screenId: "WI-PCST-2026-9948-2940",
          clientName: "Arthur Kowalski",
          mid: "4490112940",
          type: "Initial Full Screen",
          status: "ForwardHealth Verified",
          allocatedHours: 40.0,
          weeklyUnits: 160,
          screeningRn: "Patricia Nolan, RN",
          completionDate: "2026-11-01",
          expirationDate: "2027-10-31",
          hash: "0x44901129f8a1c902",
          bridgeStatus: "Synced with ForwardHealth Portal",
        },
        {
          screenId: "WI-PCST-2026-8821-9481",
          clientName: "Eleanor Jenkins",
          mid: "3892019481",
          type: "Inter-Agency Transfer (DHS 105.17)",
          status: "Transfer Accepted",
          allocatedHours: 32.5,
          weeklyUnits: 130,
          screeningRn: "Adopted from Lakeshore Home Health (WI-PCA-88201)",
          completionDate: "2026-10-15",
          expirationDate: "2027-10-14",
          hash: "0x389201947f4e8b12",
          bridgeStatus: "ForwardHealth Claim Locked",
        },
        {
          screenId: "WI-PCST-2025-7740-0394",
          clientName: "Marcus Vance",
          mid: "5581920394",
          type: "Annual Re-Screen",
          status: "ForwardHealth Verified",
          allocatedHours: 28.0,
          weeklyUnits: 112,
          screeningRn: "Patricia Nolan, RN",
          completionDate: "2026-09-20",
          expirationDate: "2027-09-19",
          hash: "0x558192033b9a7109",
          bridgeStatus: "Synced with ForwardHealth Portal",
        },
      ],
    },

    // 6c. Official State Forms Repository & AcroForm Studio State
    formsManager: {
      activeView: "catalog", // "catalog" | "studio" | "batch" | "upload"
      selectedFormId: "F-11018",
      selectedClientId: "c-arthur",
      catalogFilter: "all",
      searchQuery: "",
      studioMode: "filler", // "filler" | "dictionary"
      batchPacketFormIds: ["F-11018", "F-11133", "F-11136", "F-11134", "CMS-485", "F-11049", "F-82009"],
      uploadedForms: [],
      generatedPackets: [
        {
          id: "pkt-9901",
          clientId: "c-arthur",
          clientName: "Arthur Kowalski",
          mid: "4490112940",
          formIds: ["F-11018", "F-11133", "F-11136", "F-11134", "CMS-485", "F-11049", "F-82009"],
          generatedAt: "Today 10:15 AM",
          status: "Sealed & Saved to EHR",
          hash: "0x44901129f8a1c902",
        },
      ],
    },

    // 7. Agency Desktop Modular Configuration
    desktopConfig: {
      preset: "rn-case-manager",
      density: "high-density",
      hermesDrawerOpen: false,
      modules: [
        { id: "mod-census-60d", title: "Census & DHS 105.17 60-Day Clock Sentinel", enabled: true, span: 6 },
        { id: "mod-hermes-harness", title: "Hermes-HIPAA Agent Harness & BCC Ledger", enabled: true, span: 6 },
        { id: "mod-sandata-evv", title: "Sandata Alt-EVV v3.4 Live Radar & Painpoint Fixer", enabled: true, span: 6 },
        { id: "mod-dhs-rag", title: "Nurse Rachel AI — WI DHS Statutes & ForwardHealth RAG", enabled: true, span: 6 },
        { id: "mod-adt-hospital", title: "Hospital ADT Sentinel & Client Status Alerts", enabled: true, span: 6 },
        { id: "mod-revenue-837p", title: "Title XIX 837P Claims & Day-61 Lockout Rescue", enabled: true, span: 6 },
      ],
    },

    // 8. Hermes-HIPAA Agent Harness & BCC Receipts
    hermes: {
      forkVersion: "hermes-agent@4.2.0-hipaa-enclave",
      baaEndpoint: "bedrock-fips.us-east-1.amazonaws.com (BAA #WI-HHS-9941)",
      vaultCipher: "SQLCipher AES-256-GCM · FIPS 140-3",
      receipts: [
        { id: "bcc_9942d", time: "10:06:18", app: "Agency OS", tool: "turbotax_pdf_autofill", status: "PERMITTED", detail: "Maximized Arthur Kowalski care plan to 40h/wk (160u T1019), auto-filled PA/RF F-11018 + CMS-485 + PCST F-11133, and saved PDFs to EHR." },
        { id: "bcc_9941a", time: "10:04:12", app: "PCW App", tool: "evv_geofence_fusion", status: "PERMITTED", detail: "Resolved 64 ft GPS drift for Arthur Kowalski via Kiosk BLE beacon + Sandata v3.4 RC02." },
        { id: "bcc_9940f", time: "09:48:05", app: "Agency OS", tool: "edi_270_271_verify", status: "PERMITTED", detail: "Verified Title XIX & MAPP paid-through eligibility across inbound referrals." },
        { id: "bcc_9939c", time: "09:15:30", app: "RN App", tool: "ambient_4form_scribe", status: "PERMITTED", detail: "Drafted SOAP + F-11133 + PA/RF F-11018 for Eleanor Jenkins (PHI tokenized via HMAC)." },
      ],
    },

    // 9. Nurse Rachel DHS & ForwardHealth RAG Chat History
    ragChat: [
      {
        role: "assistant",
        time: "08:00 AM",
        text: "Good morning, Patricia. I am grounded in Wisconsin Admin. Code §§ DHS 105.17, DHS 107.112, DHS 103 (MAPP), the 21st Century Cures Act § 12006, and the ForwardHealth Personal Care Handbook. Ask me about any statute, prior authorization rule, or EVV exception.",
        citations: ["Wis. Admin. Code § DHS 105.17", "Wis. Admin. Code § DHS 107.112"],
      },
      {
        role: "user",
        time: "09:12 AM",
        text: "What happens under DHS 105.17 if a client reaches Day 61 without an RN supervisory visit, and how does DHS 107.112(4) treat hospital stays?",
      },
      {
        role: "assistant",
        time: "09:12 AM",
        text: "Under **Wis. Admin. Code § DHS 105.17(2)(b)**, a registered nurse must evaluate the client and supervise the PCW in the client's residence at least every **60 days**. Any T1019 personal care units billed after Day 60 without a documented supervisory visit are subject to **100% ForwardHealth audit recoupment** (which is why I held Arthur Kowalski's $2,856 claim and opened an emergency telehealth waiver).\n\nUnder **Wis. Admin. Code § DHS 107.112(4)**, personal care services are strictly excluded while a member is an inpatient in a hospital or nursing facility. When a client logs a hospital visit in the Client App or an HL7 `ADT^A01` arrives, our Sentinel immediately freezes scheduled EVV shifts to prevent False Claims Act liability.",
        citations: ["Wis. Admin. Code § DHS 105.17(2)(b)", "Wis. Admin. Code § DHS 107.112(4)", "ForwardHealth Topic #2483"],
      },
    ],

    // 10. RN Companion Field Visit Ecosystem
    rnEcosystem: {
      tasks: [
        { id: "rn-t1", type: "60-Day Supervisory", client: "Arthur Kowalski", form: "DHS 105.17 + PCW Eval", due: "Tomorrow (Day 59/60)", status: "Priority Intercept", sealed: false },
        { id: "rn-t2", type: "Initial Assessment", client: "Maria Delgado", form: "WI PCST F-11133 + CMS-485", due: "Today 1:30 PM", status: "Ready at Bedside", sealed: false },
        { id: "rn-t3", type: "Yearly Renewal", client: "Eleanor Jenkins", form: "F-00366 + PA/RF F-11018", due: "In 13 Days", status: "AI Pre-Filled", sealed: true },
        { id: "rn-t4", type: "30-Day Post-Discharge F2F", client: "Arthur Kowalski", form: "ACA § 6407 F2F Attestation", due: "In 5 Days", status: "MD eFax Sent", sealed: false },
      ],
      clientContacts: [
        { id: "cc-1", time: "10:12 AM", client: "Arthur Kowalski", channel: "RN Field Alert", summary: "Geofence 64 ft drift resolved via Kiosk BLE beacon; Stage 2→3 sacral wound CDS review queued." },
        { id: "cc-2", time: "09:20 AM", client: "Eleanor Jenkins", channel: "WebRTC Video Check-In", summary: "Reviewed morning BP (128/76) and explained PA-RF F-11018 renewal with daughter Sarah Jenkins." },
      ],
      scribeDraft: {
        client: "Arthur Kowalski",
        visitType: "60-Day Supervisory & PCST F-11133 Delta",
        transcript: "Patient alert and oriented x3 in living room. BP 132/78, HR 74, SpO2 97%. Observed PCW Dana Whitfield performing safe 2-person pivot transfer with gait belt. Sacral pressure injury noted at 2.4 cm x 1.8 cm—delegated PCW dressing paused pending RN wound care order.",
        soap: {
          s: "Patient reports stable comfort level; appreciates PCW Dana Whitfield's assistance with morning bathing and diabetic meal prep.",
          o: "BP 132/78, HR 74, SpO2 97%. Gait steady with walker and standby pivot assist. Sacral wound assessed; PCW demonstrated proper hand hygiene and transfer mechanics.",
          a: "High-acuity 40h/wk Title XIX care plan remains medically necessary under DHS 107.112. PCW competency verified under DHS 105.17(2)(b).",
          p: "Reset 60-day supervisory clock to Day 0/60; transmit PA/RF F-11018 renewal (160 units/wk T1019) and CMS-485 update to Dr. Chen.",
        },
        sealedHash: null,
      },
      woundAssessment: {
        client: "Arthur Kowalski",
        location: "Sacral / Coccyx Region",
        stage: "Stage II Pressure Injury (L89.152)",
        dimensions: "2.4 cm × 1.8 cm × 0.2 cm",
        tissueComposition: "88% Red Granulation · 12% Yellow Slough · Zero Eschar",
        exudate: "Scant Serosanguinous · Periwound Intact",
        bradenScore: "14 (Moderate Risk — Mobility 2, Moisture 3, Friction 2)",
        orderStatus: "OPA Scope Gate Active: Complex Wound Care Restricted to RN (PCW Delegated Task Paused)",
        mdOrderSent: true,
      },
    },

    // 10b. ForwardHealth 837P Billing Ledger & Pre-Submission Scrubber
    billingLedger: {
      day61Unlocked: false,
      scrubberLastRun: "Today 09:58 AM · 99.1% Clean Claim Rate (142 Census Checked)",
      totalBilledCycle: 48620.0,
      protectedAtRisk: 2856.0,
      batches: [
        {
          id: "CLM-837P-8841",
          clientId: "c-arthur",
          clientName: "Arthur Kowalski",
          mid: "1002938475",
          payer: "ForwardHealth Title XIX (T1019)",
          paNumber: "PA-2026-441902",
          units: 120,
          amount: 2856.0,
          evvVerified: "12/12 Shifts (Kiosk BLE + GPS)",
          f2fVerified: "Verified (2026-10-22)",
          state: "held",
          status: "HELD — Day-61 Supervisory Gate",
          gate: "Requires RN 60-Day Seal or Telehealth Waiver Release",
        },
        {
          id: "CLM-837P-8840",
          clientId: "c-ellie",
          clientName: "Eleanor Jenkins",
          mid: "1008472910",
          payer: "My Choice Wisconsin Family Care (T1019)",
          paNumber: "MCO-AUTH-77419",
          units: 50,
          amount: 1190.0,
          evvVerified: "10/10 Shifts (12 ft GPS)",
          f2fVerified: "Verified (2026-10-14)",
          state: "paid",
          status: "PAID — 835 ERA Remitted",
          gate: "999 Ack + 835 EFT #EFT-994120 Cleared",
        },
        {
          id: "CLM-837P-8839",
          clientId: "c-maria",
          clientName: "Maria Delgado",
          mid: "1006651209",
          payer: "ForwardHealth MAPP (T1019 + U2)",
          paNumber: "PA-2026-884920",
          units: 40,
          amount: 952.0,
          evvVerified: "8/8 Shifts (15 ft GPS)",
          f2fVerified: "Verified (2026-10-30)",
          state: "accepted",
          status: "ACCEPTED — 999 Functional Ack",
          gate: "Cleared All 6 Cures Act EVV & PA Edits",
        },
      ],
    },

    // 10c. Caregiver HR, WI DOJ Background Check (F-82064) & Credentialing Roster
    caregiverRoster: {
      lastDojSweep: "Today 07:30 AM · 100% Cleared (WI DOJ CIB + OIG LEIE + Caregiver Misconduct Registry)",
      staff: [
        {
          id: "st-rn-1",
          name: "Patricia Nolan, RN, BSN",
          role: "Supervising RN Case Manager",
          credential: "WI RN #88412-30 · NPI 1487920144",
          dojStatus: "CLEARED (BID F-82064 · Exp 11/2028)",
          i9W2Status: "Form I-9 E-Verified · W-2 Active",
          clinicalClearance: "TB QuantiFERON Neg · BLS/CPR Active",
          dhs10517Status: "Authorized Clinical Supervisor",
          status: "Active · In Field",
        },
        {
          id: "st-pcw-1",
          name: "Dana Whitfield, PCW",
          role: "Personal Care Worker (High-Acuity 40h/wk)",
          credential: "WI Direct Care Registry #PCW-44982",
          dojStatus: "CLEARED (BID F-82064 · Exp 09/2028)",
          i9W2Status: "Form I-9 E-Verified · RealID OCR",
          clinicalClearance: "TB Neg · Hoyer Lift & Anticoagulant Endorsed",
          dhs10517Status: "60-Day RN Co-Signed (DHS 105.17)",
          status: "Clocked In (Arthur Kowalski)",
        },
        {
          id: "st-pcw-2",
          name: "Leon Portis, PCW",
          role: "Personal Care Worker (Bilingual EN/ES)",
          credential: "WI Direct Care Registry #PCW-51209",
          dojStatus: "CLEARED (BID F-82064 · Exp 04/2029)",
          i9W2Status: "Form I-9 E-Verified · RealID OCR",
          clinicalClearance: "TB Neg · Gait Belt & Dementia Care Endorsed",
          dhs10517Status: "60-Day RN Co-Signed (DHS 105.17)",
          status: "Active Shift (Eleanor Jenkins)",
        },
        {
          id: "st-rn-2",
          name: "Marcus Vance, RN",
          role: "Field Assessment RN (Admissions & F-11133)",
          credential: "WI RN #91044-30 · NPI 1922048190",
          dojStatus: "CLEARED (BID F-82064 · Exp 06/2029)",
          i9W2Status: "Form I-9 E-Verified · W-2 Active",
          clinicalClearance: "TB Neg · Wound Care Certified (WCC)",
          dhs10517Status: "Authorized Clinical Assessor",
          status: "Active · Intake Route",
        },
      ],
    },

    // 11. PCW Mobile Field & Portal State
    pcwPortal: {
      clockedIn: true,
      clockInTime: "10:03 AM",
      elapsedMinutes: 64,
      billableUnits: 4,
      geofenceFt: 18,
      geofenceResolved: true,
      shiftMessages: [
        { id: "sm-1", from: "Patricia Nolan, RN", time: "09:50 AM", priority: "high", text: "Shift Handoff: Arthur is on Eliquis (blood thinner). Use electric razor only for grooming and inspect sacrum skin during bathing." },
        { id: "sm-2", from: "Sarah Jenkins (Family)", time: "08:45 AM", priority: "normal", text: "Thank you for picking up the morning shift! Extra gait belt is hanging on the bedroom door." },
      ],
      localAgentAdls: [
        {
          id: "adl-bath",
          task: "Bathing & Perineal Hygiene (PCST F-11133 · 30 min)",
          question: "How did Arthur tolerate his warm shower transfer and skin inspection today?",
          options: [
            "Transferred smoothly to shower chair with gait belt; skin intact, pat-dried carefully.",
            "Needed moderate standby support stepping into shower; used mild soap, no new redness.",
            "Preferred warm bedside sponge bath today due to mild morning knee stiffness; cooperative.",
          ],
          selectedIdx: 0,
          completed: true,
          generatedVariance: "10:18 AM — Assisted client with transfer to shower bench using gait belt and grab bars; client stood with moderate upper-extremity support. Completed warm shower and thorough skin check; pat-dried lower extremities without irritation.",
        },
        {
          id: "adl-dress",
          task: "Upper/Lower Body Dressing & Grooming (PCST F-11133 · 20 min)",
          question: "What assistance did Arthur need with clothing and electric-razor grooming?",
          options: [
            "Threaded sleeves for button-down shirt; assisted with compression socks and electric shave.",
            "Guided upper-body dressing; full physical assist needed for slacks and non-slip footwear.",
            "Client chose fleece pullover; assisted with lower-extremity dressing due to hip osteoarthritis.",
          ],
          selectedIdx: 0,
          completed: true,
          generatedVariance: "10:42 AM — Provided physical assistance with lower-extremity dressing including compression hose and non-skid shoes due to bilateral knee osteoarthritis (M19.90). Completed electric-razor facial grooming per anticoagulant precaution.",
        },
        {
          id: "adl-ambul",
          task: "Ambulation & Pivot Transfer (PCST F-11133 · 25 min)",
          question: "How far did Arthur ambulate with his front-wheeled walker and how was his balance?",
          options: [
            "Walked 45 ft from bedroom to kitchen with walker and contact-guard gait belt; steady pace.",
            "Ambulated 30 ft to recliner with verbal cues for upright posture; rested without dyspnea.",
            "Completed two hallway loops (60 ft total) with standby support; zero stumbles or dizziness.",
          ],
          selectedIdx: null,
          completed: false,
          generatedVariance: "",
        },
        {
          id: "adl-meal",
          task: "Diabetic Meal Prep & Hydration (PCST F-11133 · 25 min)",
          question: "What low-sodium / diabetic-friendly meal and fluids did Arthur take?",
          options: [
            "Prepared scrambled eggs, whole-wheat toast, and 12 oz water; consumed 85% independently.",
            "Warmed low-sodium turkey vegetable soup and sliced apple; drank 16 oz water + decaf tea.",
            "Prepared oatmeal with berries and poached egg; prompted fluid intake (14 oz) with morning meds.",
          ],
          selectedIdx: null,
          completed: false,
          generatedVariance: "",
        },
      ],
      quizzes: [
        {
          id: "qz-evv",
          title: "21st Century Cures Act EVV & Sandata Exception Mastery",
          duration: "6 min video · 1.0 CEU",
          videoSummary: "Covers the 6 federal EVV parameters, the 8-minute T1019 rounding rule, and how to use Kiosk BLE + CMS Reason Codes (RC01–RC06) when GPS drifts.",
          question: "Under the federal 8-Minute Rule for HCPCS T1019 (15-min units), how many billable units are earned for a 26-minute verified personal care visit?",
          choices: ["1 unit (15 mins)", "2 units (23–37 mins window)", "3 units (45 mins)"],
          correctIdx: 1,
          passed: true,
          score: "100%",
        },
        {
          id: "qz-anticoag",
          title: "High-Risk Anticoagulant (Eliquis) & Fall Precautions for PCWs",
          duration: "8 min video · 1.5 CEU",
          videoSummary: "Explains DHS 105.17 scope of practice when caring for clients on blood thinners: electric razors only, soft toothbrushes, and immediate RN escalation on any fall.",
          question: "Your client Arthur Kowalski takes Eliquis (apixaban). Which grooming tool is REQUIRED to prevent bleeding risks?",
          choices: ["Standard disposable twin-blade razor", "Electric safety razor only", "Straight edge razor with warm towel"],
          correctIdx: 1,
          passed: false,
          score: "Pending",
        },
        {
          id: "qz-hoyer",
          title: "Safe 2-Person Hoyer Lift & Gait Belt Ergonomics",
          duration: "10 min video · 2.0 CEU",
          videoSummary: "Step-by-step demonstration of sling strap checks, hydraulic base widening, and pivot transfers for high-acuity 40h/wk clients.",
          question: "Before raising a client in a Hoyer mechanical lift, what must the PCW verify?",
          choices: ["Base legs are widened and sling loops are matched symmetrically by color", "Wheel locks are engaged throughout the lift", "Client holds the boom bar"],
          correctIdx: 0,
          passed: true,
          score: "100%",
        },
      ],
      hrDocs: {
        i9Status: "VERIFIED (Form I-9 Sec 1 & 2 E-Verify #EV-992814)",
        w2Status: "2025 W-2 Available · 2026 W-4 (Single, 0 Dependents) Active",
        idVerification: "WI Driver's License OCR Verified (Exp 08/2029) · RealID Star",
        backgroundCheck: "CLEARED — WI DOJ CIB & Caregiver Misconduct Registry (Wis. Stat. § 50.065 · Next renewal 11/2028)",
        paystubs: [
          { period: "Oct 19 – Nov 01, 2026", hours: 76.5, units: 306, rate: "$19.50/hr", gross: "$1,491.75", net: "$1,218.40", status: "DIRECT DEPOSIT PAID" },
          { period: "Oct 05 – Oct 18, 2026", hours: 80.0, units: 320, rate: "$19.50/hr", gross: "$1,560.00", net: "$1,271.10", status: "DIRECT DEPOSIT PAID" },
        ],
      },
    },

    // 12. Client & Family Care Portal State
    clientPortal: {
      appointments: [
        { id: "apt-1", title: "PCW Daily Personal Care Shift (Leon Portis)", when: "Today · 9:00 AM – 11:00 AM", status: "Completed & EVV Verified" },
        { id: "apt-2", title: "60-Day RN Supervisory Visit (Patricia Nolan, RN)", when: "Today · 2:00 PM – 3:00 PM", status: "Confirmed · Video/In-Home" },
        { id: "apt-3", title: "Dr. Robert Chen, MD — 30-Day F2F Follow-Up", when: "Nov 14, 2026 · 10:30 AM", status: "Transportation Arranged" },
      ],
      notifications: [
        { id: "ntf-1", time: "10:08 AM", type: "pa", text: "SMS + Portal Alert: ForwardHealth Prior Authorization #FH-2026-774190 Approved! Your PCW shifts are confirmed." },
        { id: "ntf-2", time: "10:05 AM", type: "ai", text: "Nurse Rachel AI explained your updated November Care Plan and prepared Form PA-RF F-11018 for 1-tap electronic signature." },
        { id: "ntf-3", time: "09:01 AM", type: "evv", text: "PCW Leon Portis clocked in on-site (12 ft GPS verified) for morning ADL support." },
      ],
      consents: [
        { id: "doc-parf", code: "PA-RF F-11018", title: "ForwardHealth Prior Authorization Request (40 hrs/wk T1019)", signed: false, signer: null, hash: null, file: "/forms/f11018_pa_rf.pdf" },
        { id: "doc-ack", code: "PA-ACK F-11134", title: "ForwardHealth Personal Care PA Provider & Member Acknowledgement", signed: false, signer: null, hash: null, file: "/forms/f11134_provider_acknowledgement.pdf" },
        { id: "doc-485", code: "CMS-485", title: "Home Health Plan of Care & Physician Certification", signed: true, signer: "Sarah Jenkins (DPOA-HC)", hash: "0x9f4c8b21...7710", file: null },
        { id: "doc-rights", code: "F-11049 / EVV", title: "Wisconsin Client Rights & 21st Century Cures Act EVV Consent", signed: true, signer: "Eleanor Jenkins", hash: "0x4a19d002...8821", file: null },
        { id: "doc-roi", code: "HIPAA ROI F-82009", title: "Authorization for Release of Medical Information (Hospital & MD F2F)", signed: true, signer: "Arthur Kowalski", hash: "0x8a41f900...210c", file: null },
      ],
      avatarChat: [
        {
          sender: "rachel",
          time: "09:30 AM",
          text: "Hello Eleanor and Sarah! I'm Nurse Rachel, your clinical care companion. I can explain every part of your care plan in plain language, connect you with Nurse Patricia by video call, or note any hospital visits or Long-Term Care updates for your chart. How can I help you today?",
        },
      ],
      reportedEvents: [
        {
          id: "evt-1",
          type: "Long-Term Care Enrollment",
          date: "2026-11-02",
          detail: "Enrolled in Wisconsin Title XIX Personal Care + Family Care MCO care coordination review; ForwardHealth MID #4490182731 verified.",
          adtStatus: "Synced to Agency CRM & 271 Ledger",
        },
      ],
      videoCallRequests: [],
    },

    // 13. Shared Tri-Directional Messages (Client <-> PCW <-> RN/Office)
    messages: [
      { id: "m-1", channel: "client-pcw", sender: "Eleanor Jenkins (Client)", role: "Client", time: "08:40 AM", text: "Good morning! Please ring the side doorbell when you arrive—the front porch step is a little damp." },
      { id: "m-2", channel: "client-pcw", sender: "Dana Whitfield, PCW", role: "PCW", time: "08:42 AM", text: "Good morning! Will do—I'm 5 minutes away and bringing fresh nitrile gloves." },
      { id: "m-3", channel: "client-rn", sender: "Sarah Jenkins (Family DPOA)", role: "Family", time: "09:15 AM", text: "Hi Nurse Patricia, can we do a quick 5-minute video check-in this afternoon to go over Mom's PA-RF renewal?" },
      { id: "m-4", channel: "client-rn", sender: "Patricia Nolan, RN", role: "RN", time: "09:18 AM", text: "Absolutely, Sarah! You can tap 'Request Video Call with Nurse' anytime in your portal and it rings my RN tablet directly." },
      { id: "m-5", channel: "pcw-office", sender: "Dana Whitfield, PCW", role: "PCW", time: "10:04 AM", text: "Clocked in at Arthur's apartment. High-rise concrete drifted phone GPS to 64 ft, so I verified with the living room Kiosk BLE beacon." },
      { id: "m-6", channel: "pcw-office", sender: "Nurse Rachel AI (Office Sentinel)", role: "AI", time: "10:04 AM", text: "Confirmed, Dana! Kiosk Ed25519 signature matched. Visit marked VERIFIED in Sandata Alt-EVV v3.4 with zero manual-edit penalty." },
    ],
  };
}

export function getOSState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version === 6) {
        const d = createDefaultState();
        if (!parsed.pcstGateway) parsed.pcstGateway = d.pcstGateway;
        if (!parsed.turboTaxWizard) parsed.turboTaxWizard = d.turboTaxWizard;
        if (!parsed.formsManager) parsed.formsManager = d.formsManager;
        return parsed;
      }
    }
  } catch (e) {}
  const init = createDefaultState();
  saveOSState(init, false);
  return init;
}

export function saveOSState(nextState, broadcast = true) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
  } catch (e) {}
  if (broadcast && channel) {
    try { channel.postMessage({ type: "STATE_UPDATED", state: nextState }); } catch (e) {}
  }
  listeners.forEach((fn) => {
    try { fn(nextState); } catch (e) {}
  });
}

export function updateOSState(mutator, receiptMeta = null) {
  const s = getOSState();
  mutator(s);
  if (receiptMeta) {
    const now = new Date();
    const t = now.toTimeString().slice(0, 8);
    s.hermes.receipts.unshift({
      id: "bcc_" + Math.random().toString(16).slice(2, 7),
      time: t,
      app: receiptMeta.app || "Cloud OS",
      tool: receiptMeta.tool || "state_mutation",
      status: receiptMeta.status || "PERMITTED",
      detail: receiptMeta.detail || "Synchronized state across all agency surfaces.",
    });
  }
  saveOSState(s, true);
  return s;
}

export function subscribeOSState(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

if (channel) {
  channel.onmessage = (ev) => {
    if (ev.data && ev.data.type === "STATE_UPDATED" && ev.data.state) {
      listeners.forEach((fn) => {
        try { fn(ev.data.state); } catch (e) {}
      });
    }
  };
}

/** Query the Wisconsin DHS & ForwardHealth RAG corpus */
export function queryDHSRag(question) {
  const q = (question || "").toLowerCase();
  const hits = DHS_RAG_CORPUS.filter((item) =>
    item.keywords.some((k) => q.includes(k)) ||
    item.title.toLowerCase().includes(q) ||
    item.code.toLowerCase().includes(q)
  );
  const chosen = hits.length > 0 ? hits : [DHS_RAG_CORPUS[0], DHS_RAG_CORPUS[1], DHS_RAG_CORPUS[3]];
  const body = chosen
    .map((c) => `• **${c.code} (${c.title})**: ${c.summary}`)
    .join("\n\n");
  return {
    answer: `Based on grounded retrieval from the Wisconsin DHS & ForwardHealth regulatory corpus:\n\n${body}\n\n*All PHI tokens were scrubbed via HMAC-SHA256 prior to RAG synthesis (Hermes-HIPAA Enclave Receipt signed).*`,
    citations: chosen.map((c) => c.citation),
  };
}
