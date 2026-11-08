// Module: Billing & EVV (ForwardHealth 837P / 999 claims, Sandata EVV, and the
// Day-61 recoupment-lockout watch).
import { renderAgencyWorkspace } from "../os-workspaces.js";

export default {
  id: "billing",
  tabId: "ltc-billing",
  label: "Billing & EVV",
  shortLabel: "837P / 999 claims & EVV",
  icon: "dollar",
  badge: "$2.8k hold",
  render(container, ctx) {
    renderAgencyWorkspace(container, this.tabId, ctx);
  },
};
