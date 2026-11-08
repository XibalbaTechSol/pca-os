// Module: ROI, E-Sign & Messaging (send/receive HIPAA ROIs and e-signatures that
// auto-save to the EHR, plus client & PCW SMS / push dispatch).
import { renderAgencyWorkspace } from "../os-workspaces.js";

export default {
  id: "roi-comms",
  tabId: "roi-sms-esign",
  label: "ROI, E-Sign & Messaging",
  shortLabel: "ROI / e-sign / SMS hub",
  icon: "send",
  badge: "Live",
  render(container, ctx) {
    renderAgencyWorkspace(container, this.tabId, ctx);
  },
};
