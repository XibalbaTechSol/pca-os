// Desktop OS module registry.
//
// This is the single source of truth for which operational modules the Agency
// Desktop OS exposes and in what order. The shell (desktop-os.html) builds its
// one navigation rail and renders the active workspace purely from this list —
// it hard-codes no domains. To add, remove, or reorder a module, change only
// this file: import the module and place it in AGENCY_MODULES.
//
// Each module is a self-contained descriptor:
//   { id, tabId, label, shortLabel, icon, badge, render(container, ctx) }
import referrals from "./referrals.js";
import careMaximizer from "./care-maximizer.js";
import ehrCrm from "./ehr-crm.js";
import roiComms from "./roi-comms.js";
import governance from "./governance.js";
import billing from "./billing.js";
import hrSecurity from "./hr-security.js";

export const AGENCY_MODULES = [
  referrals,
  careMaximizer,
  ehrCrm,
  roiComms,
  governance,
  billing,
  hrSecurity,
];

/** Resolve a module by its own id, or by the legacy workspace tabId it renders. */
export function getModule(idOrTabId) {
  return (
    AGENCY_MODULES.find((m) => m.id === idOrTabId) ||
    AGENCY_MODULES.find((m) => m.tabId === idOrTabId) ||
    AGENCY_MODULES[0]
  );
}
