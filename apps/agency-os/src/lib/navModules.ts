import {
  Activity,
  BadgeCheck,
  Bookmark,
  Building2,
  Calculator,
  Calendar,
  CalendarClock,
  ClipboardCheck,
  Code2,
  DollarSign,
  FileSignature,
  FolderOpen,
  HeartPulse,
  LayoutDashboard,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Printer,
  Receipt,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Stethoscope,
  Users,
} from "lucide-react";
import type { ComponentType } from "react";
import type { AgencyView } from "@/store/agencyStore";

/**
 * Single source of truth for nav modules. The sidebar (App) and the
 * Agency Dashboard module widgets both derive from this list, so adding
 * a module here automatically gives it a configurable dashboard widget.
 */
export interface NavModule {
  id: AgencyView;
  /** Short nav label — aim ≤2 words; full name lives in `full`. */
  label: string;
  /** Full descriptive name for tooltips, widgets, and page context. */
  full?: string;
  icon: ComponentType<{ className?: string }>;
}

export interface NavSection {
  heading: string;
  items: NavModule[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    heading: "Care",
    items: [
      { id: "referral-intake", label: "Referrals", full: "Referral & Intake", icon: Users },
      { id: "prior-auth", label: "Prior Auth", full: "Prior Authorization", icon: ClipboardCheck },
      { id: "pa-copilot", label: "PA Copilot", icon: Sparkles },
      { id: "sixty-day", label: "60-Day Recerts", full: "60-Day Recerts & Supervisory", icon: CalendarClock },
      { id: "pcst", label: "PCST (F-11133)", icon: FileSignature },
      { id: "forwardhealth-eligibility", label: "Eligibility", full: "ForwardHealth Eligibility (270/271)", icon: ShieldCheck },
      { id: "submitted-pas", label: "Submitted PAs", icon: ClipboardCheck },
      { id: "care-maximizer", label: "Care Maximizer", full: "Care Maximizer & 271", icon: Calculator },
      { id: "ehr", label: "Clients", full: "Client Roster", icon: HeartPulse },
      { id: "clinical", label: "Care Plans", full: "Care Plans & e-MAR", icon: Stethoscope },
      { id: "chat", label: "Nurse Rachel", full: "Nurse Rachel AI", icon: Sparkles },
      { id: "pcw-crm", label: "PCW Workforce", full: "PCW Workforce CRM", icon: Users },
      { id: "contacts", label: "Contacts", full: "Contacts Directory", icon: Building2 },
      { id: "npi", label: "NPI Registry", icon: Stethoscope },
      { id: "calendar", label: "RN Calendar", full: "Nurse Visits Calendar", icon: Calendar },
      { id: "scheduling", label: "Scheduling", full: "Shift Scheduler & Payroll", icon: CalendarClock },
      { id: "evv", label: "EVV", full: "Sandata EVV Console", icon: MapPin },
      { id: "portals", label: "Portals", full: "Client & Field Portals", icon: Smartphone },
    ],
  },
  {
    heading: "Messages",
    items: [
      { id: "email", label: "Email", full: "Agency Email", icon: Mail },
      { id: "fax", label: "Fax", full: "HIPAA Fax Center", icon: Printer },
      { id: "voip", label: "Phone", full: "Agency VoIP Phone & SMS", icon: Phone },
      { id: "interoffice", label: "Team Chat", full: "Interoffice Team Chat", icon: MessageSquare },
    ],
  },
  {
    heading: "Operations",
    items: [
      { id: "dashboard", label: "Dashboard", full: "Agency Dashboard", icon: LayoutDashboard },
      { id: "generative-ui", label: "Generative UI", full: "Generative UI Studio", icon: Sparkles },
      { id: "integrity-pilot", label: "Integrity Pilot", full: "Integrity Protocol Pilot", icon: ShieldCheck },
      { id: "cortex-telemetry", label: "Cortex", full: "Cortex Telemetry", icon: Activity },
      { id: "billing", label: "837P Billing", full: "837P Billing, Claims & 835 ERA", icon: DollarSign },
      { id: "incidents-grievances", label: "Incidents", full: "Incidents & Grievances", icon: Receipt },
      { id: "audit", label: "Audit & DQA", full: "Audit & DQA Compliance", icon: ShieldCheck },
      { id: "compliance", label: "Compliance", full: "Exclusions, RN & ROI", icon: BadgeCheck },
      { id: "fh-forms", label: "ForwardHealth Forms", icon: ClipboardCheck },
      { id: "forms", label: "Forms Studio", icon: ClipboardCheck },
      { id: "release-of-information", label: "Release of Info", full: "Release of Information", icon: Building2 },
      { id: "esign", label: "e-Sign & PDFs", full: "e-Signature & PDFs", icon: FileSignature },
      { id: "files", label: "Drive", icon: FolderOpen },
      { id: "system-admin", label: "System Admin", full: "System Admin & Logs", icon: Server },
      { id: "artifacts", label: "Artifacts", full: "Saved Artifacts", icon: Bookmark },
      { id: "playground", label: "Playground", full: "OpenUI Playground", icon: Code2 },
    ],
  },
];

export const NAV_MODULES: Array<NavModule & { section: string }> =
  NAV_SECTIONS.flatMap((section) =>
    section.items.map((item) => ({ ...item, section: section.heading })),
  );
