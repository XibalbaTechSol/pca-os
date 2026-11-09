// Module: Wisconsin PCST Gateway (Wraps Wisconsin Personal Care Screening Tool,
// generates statutory ADL score allocations, handles inter-agency transfers under Wis. Admin. Code § DHS 105.17,
// and integrates with Playwright ForwardHealth headless automation bridge).
import { renderAgencyWorkspace } from "../os-workspaces.js";

export default {
  id: "pcst-gateway",
  tabId: "pcst-gateway",
  label: "Wisconsin PCST Gateway",
  shortLabel: "Generate & Transfer PCST",
  icon: "route",
  badge: "DHS",
  category: "Clinical & Care",
  render(container, ctx) {
    renderAgencyWorkspace(container, this.tabId, ctx);
  },
};
