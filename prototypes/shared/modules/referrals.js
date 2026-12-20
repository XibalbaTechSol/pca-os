// Module: Referrals & Prior Auth (the 6-stage Referral → PA approval pipeline).
// A Desktop OS module owns its own nav metadata and render entry point. The
// shell discovers modules only through the registry, so adding or removing a
// module is a one-line change in modules/index.js — nothing in the shell.
import { renderAgencyWorkspace } from "../os-workspaces.js";

export default {
  id: "referrals",
  tabId: "kanban-pa",
  label: "Referrals & Prior Auth",
  shortLabel: "Referral → PA pipeline",
  icon: "dashboard",
  badge: "6 Stages",
  category: "Scheduling & Intake",
  render(container, ctx) {
    renderAgencyWorkspace(container, this.tabId, ctx);
  },
};
