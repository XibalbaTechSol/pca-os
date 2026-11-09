// Desktop OS module registry.
//
// This is the single source of truth for which operational modules the Agency
// Desktop OS exposes and in what order. The shell (desktop-os.html) builds its
// one navigation rail and renders the active workspace purely from this list.
//
// Each entry in the nav bar is a single module:
//   - Clinical & Care: Referrals & Intake, Care Maximizer, Clinical EHR Chart, Client CRM, Document Vault, ROI & E-Signatures, Contacts Directory
//   - Communications: eFax Center, HIPAA Email, Voice & Voicemail, Video Calls, Messaging & SMS
//   - Operations & Compliance: LTC Claims Billing, Sandata EVV & GPS, Caregiver Background, HR & Security, Governance & DHS RAG
import referrals from "./referrals.js";
import careMaximizer from "./care-maximizer.js";
import pcstGateway from "./pcst-gateway.js";
import formsManager from "./forms-manager.js";
import nurseRachelAi from "./nurse-rachel-ai.js";
import ehr from "./ehr.js";
import crm from "./crm.js";
import vault from "./vault.js";
import roiEsign from "./roi-esign.js";
import contacts from "./contacts.js";

import fax from "./fax.js";
import email from "./email.js";
import voice from "./voice.js";
import video from "./video.js";
import messaging from "./messaging.js";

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
  // Clinical & Care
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

  // Communications Suite (Dedicated Single Modules)
  fax,
  email,
  voice,
  video,
  messaging,

  // Operations & Compliance
  billing,
  eligibility,
  evv,
  background,
  hrSecurity,
  governance,
  npiRegistry,
  licenseVerification,
  claimsDocuments,

  // System & Settings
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

  // Legacy tab aliases
  if (idOrTabId === "ehr-crm") return ehr;
  if (idOrTabId === "ltc-billing") return billing;
  if (idOrTabId === "sandata-evv") return evv;
  if (idOrTabId === "roi-comms" || idOrTabId === "roi-sms-esign") return roiEsign;

  return AGENCY_MODULES[0];
}

export {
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
  ehrCrm,
  roiComms,
};
