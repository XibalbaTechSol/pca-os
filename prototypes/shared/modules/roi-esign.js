// Module: ROI & E-Signatures (HIPAA Release of Information, Physician F2F, PA-RF, CMS-485 E-Sign)
import { renderAgencyWorkspace } from "../os-workspaces.js";

export default {
  id: "roi-esign",
  tabId: "roi-sms-esign",
  label: "ROI & E-Signatures",
  shortLabel: "HIPAA ROI · E-Signatures & Vault Filing",
  icon: "signature",
  badge: "Ed25519",
  category: "Clinical & Care",
  render(container, ctx) {
    renderAgencyWorkspace(container, this.tabId, ctx);
  },
};
