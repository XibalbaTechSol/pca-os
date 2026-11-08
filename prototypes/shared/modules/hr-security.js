// Module: HR & Credentialing (caregiver onboarding, I-9 / background checks, DOJ
// credentialing, and workforce security).
import { renderAgencyWorkspace } from "../os-workspaces.js";

export default {
  id: "hr-security",
  tabId: "hr-security",
  label: "HR & Credentialing",
  shortLabel: "Onboarding, DOJ & security",
  icon: "shield",
  badge: "DOJ",
  render(container, ctx) {
    renderAgencyWorkspace(container, this.tabId, ctx);
  },
};
