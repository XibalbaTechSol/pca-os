// Module: EHR / CRM & Document Vault (unified client chart, e-MAR, payer 271,
// care team, and the sealed EHR document vault).
import { renderAgencyWorkspace } from "../os-workspaces.js";

export default {
  id: "ehr-crm",
  tabId: "ehr-crm",
  label: "EHR / CRM & Vault",
  shortLabel: "Client chart, e-MAR & vault",
  icon: "vitals",
  badge: "Unified",
  category: "Clinical & Care",
  render(container, ctx) {
    renderAgencyWorkspace(container, this.tabId, ctx);
  },
};
