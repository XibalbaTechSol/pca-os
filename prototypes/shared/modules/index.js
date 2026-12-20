// Desktop OS module registry.
//
// This is the single source of truth for which operational modules the Agency
// Desktop OS exposes and in what order. The shell (desktop-os.html) builds its
// one navigation rail and renders the active workspace purely from this list.
//
// Modules:
//   - Clinical & Care:
//       Calendar & Sessions, Assessments & Protocols, Data Collection & Notes,
//       Clinical Graphs & Analytics, Referrals & Intake, Care Maximizer,
//       Clinical EHR Chart, Client CRM, Document Vault, ROI & E-Signatures, Contacts Directory
//   - Communications:
//       eFax Center, HIPAA Email, Voice & Voicemail, Video Calls, Messaging & SMS
//   - Operations & Compliance:
//       Supervision & QA Center, Agency Payroll & Timesheets, ABA Matrix Parity Gallery,
//       LTC Claims Billing, Eligibility, Sandata EVV & GPS, Caregiver Background,
//       HR & Security, Governance & DHS RAG, NPI Registry, License Verification, Claims Documents
//   - System & Settings:
//       Settings & Configuration

import calendar from "./calendar.js";
import assessments from "./assessments.js";
import dataCollection from "./data-collection.js";
import graphs from "./graphs.js";
import referrals from "./referrals.js";
import careMaximizer from "./care-maximizer.js";
import pcstGateway from "./pcst-gateway.js";
import formsManager from "./forms-manager.js";
import nurseRachelAi from "./nurse-rachel-ai.js";
import ehr from "./ehr.js";
import emar from "./emar.js";
import crm from "./crm.js";
import vault from "./vault.js";
import roiEsign from "./roi-esign.js";
import contacts from "./contacts.js";

import fax from "./fax.js";
import email from "./email.js";
import voice from "./voice.js";
import video from "./video.js";
import messaging from "./messaging.js";

import supervisionQa from "./supervision-qa.js";
import incidentReporting from "./incident-reporting.js";
import payroll from "./payroll.js";
import abamatrixParity from "./abamatrix-parity.js";
import billing from "./billing.js";
import eligibility from "./eligibility.js";
import evv from "./evv.js";
import background from "./background.js";
import hrSecurity from "./hr-security.js";
import governance from "./governance.js";
import npiRegistry from "./npi-registry.js";
import licenseVerification from "./license-verification.js";
import claimsDocuments from "./claims-documents.js";
import settings from "./settings.js";

import ehrCrm from "./ehr-crm.js";
import roiComms from "./roi-comms.js";

export const AGENCY_MODULES = [
  // Clinical Care (6)
  nurseRachelAi,
  ehr,
  emar,
  assessments,
  dataCollection,
  graphs,

  // Scheduling & Intake (5)
  calendar,
  referrals,
  crm,
  contacts,
  careMaximizer,

  // Forms & Records (4)
  pcstGateway,
  formsManager,
  roiEsign,
  vault,

  // Communications (5)
  video,
  messaging,
  fax,
  email,
  voice,

  // Billing & EVV (5)
  evv,
  billing,
  eligibility,
  claimsDocuments,
  payroll,

  // Quality & Compliance (7)
  supervisionQa,
  incidentReporting,
  governance,
  background,
  hrSecurity,
  licenseVerification,
  npiRegistry,

  // System (1)
  settings,
];

/** Resolve a module by its own id, or by the legacy workspace tabId it renders. */
export function getModule(idOrTabId) {
  if (!idOrTabId) return AGENCY_MODULES[0];

  // Direct match by ID
  const byId = AGENCY_MODULES.find((m) => m.id === idOrTabId);
  if (byId) return byId;

  // Direct match by tabId
  const byTab = AGENCY_MODULES.find((m) => m.tabId === idOrTabId);
  if (byTab) return byTab;

  // Aliases & Legacy tab bindings
  if (idOrTabId === "calendar" || idOrTabId === "sessions") return calendar;
  if (idOrTabId === "assessments" || idOrTabId === "protocols") return assessments;
  if (idOrTabId === "data-collection" || idOrTabId === "quick-collect") return dataCollection;
  if (idOrTabId === "graphs" || idOrTabId === "analytics") return graphs;
  if (idOrTabId === "supervision" || idOrTabId === "qa") return supervisionQa;
  if (idOrTabId === "incident" || idOrTabId === "incidents") return incidentReporting;
  if (idOrTabId === "emar" || idOrTabId === "medications") return emar;
  if (idOrTabId === "payroll" || idOrTabId === "timesheets") return payroll;
  if (idOrTabId === "abamatrix-parity" || idOrTabId === "abamatrix" || idOrTabId === "parity") return abamatrixParity;
  if (idOrTabId === "ehr-crm") return ehr;
  if (idOrTabId === "ltc-billing") return billing;
  if (idOrTabId === "sandata-evv") return evv;
  if (idOrTabId === "roi-comms" || idOrTabId === "roi-sms-esign") return roiEsign;

  return AGENCY_MODULES[0];
}

export {
  calendar,
  assessments,
  dataCollection,
  graphs,
  referrals,
  careMaximizer,
  pcstGateway,
  formsManager,
  nurseRachelAi,
  ehr,
  crm,
  vault,
  roiEsign,
  contacts,
  fax,
  email,
  voice,
  video,
  messaging,
  supervisionQa,
  incidentReporting,
  payroll,
  abamatrixParity,
  billing,
  eligibility,
  evv,
  background,
  hrSecurity,
  governance,
  npiRegistry,
  licenseVerification,
  claimsDocuments,
  settings,
  emar,
  ehrCrm,
  roiComms,
};
