// Module: Care Maximizer & PDF Auto-Fill (TurboTax-style clinical interview that
// maximizes justifiable T1019 hours and auto-fills the PA/RF, CMS-485 & PCST PDFs).
import { renderAgencyWorkspace } from "../os-workspaces.js";

export default {
  id: "care-maximizer",
  tabId: "turbotax-pdf",
  label: "Care Maximizer & PDF Auto-Fill",
  shortLabel: "Guided clinical Q&A → PDFs",
  icon: "spark",
  badge: "AI",
  category: "Scheduling & Intake",
  render(container, ctx) {
    renderAgencyWorkspace(container, this.tabId, ctx);
  },
};
