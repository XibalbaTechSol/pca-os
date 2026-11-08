// Module: Governance & DHS RAG (Hermes-HIPAA harness, AIS governor zones, PHI
// de-identification, signed BCC receipts, and the Wisconsin DHS / ForwardHealth
// statutory RAG assistant).
import { renderAgencyWorkspace } from "../os-workspaces.js";

export default {
  id: "governance",
  tabId: "hermes-rag",
  label: "Governance & DHS RAG",
  shortLabel: "Hermes-HIPAA & statutory RAG",
  icon: "cpu",
  badge: "RAG",
  category: "Operations & Compliance",
  render(container, ctx) {
    renderAgencyWorkspace(container, this.tabId, ctx);
  },
};
