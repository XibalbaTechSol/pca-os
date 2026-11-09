// Module: Official State Forms Repository & Interactive AcroForm Studio (Manage 100% fillable PDF forms from WI DHS, ForwardHealth & CMS)
import { renderAgencyWorkspace } from "../os-workspaces.js";

export default {
  id: "forms-manager",
  tabId: "forms-manager",
  label: "Official State Forms Repository",
  shortLabel: "Fillable Forms (10)",
  icon: "doc",
  badge: "663 Fields",
  category: "Clinical & Care",
  render(container, ctx) {
    renderAgencyWorkspace(container, this.tabId, ctx);
  },
};
