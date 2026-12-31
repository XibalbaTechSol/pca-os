import {
  Activity,
  BadgeCheck,
  Bookmark,
  Building2,
  Calculator,
  Calendar,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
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
 * Single source of truth for nav modules. The sidebar (App), Command Palette,
 * Breadcrumbs, and Agency Dashboard module widgets all derive from this list.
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
    heading: "Overview",
    items: [
      { id: "dashboard", label: "Dashboard", full: "Agency Operations Dashboard", icon: LayoutDashboard },
      { id: "chat", label: "Nurse Rachel", full: "Nurse Rachel AI Copilot", icon: Sparkles },
    ],
  },
  {
    heading: "Care & Clinical",
    items: [
      { id: "referral-intake", label: "Referrals", full: "Referral & Intake", icon: Users },
      { id: "ehr", label: "Clients", full: "Client Roster & EHR", icon: HeartPulse },
      { id: "assessments", label: "Assessments", full: "Clinical Assessments & Goal Banks", icon: ClipboardList },
      { id: "clinical", label: "Care Plans", full: "Care Plans & e-MAR", icon: Stethoscope },
      { id: "sixty-day", label: "60-Day Recerts", full: "60-Day Recerts & Supervisory", icon: CalendarClock },
      { id: "pcst", label: "PCST (F-11133)", full: "Personal Care Screening Tool (F-11133)", icon: FileSignature },
      { id: "calendar", label: "RN Calendar", full: "Nurse Visits Calendar", icon: Calendar },
      { id: "incidents-grievances", label: "Incidents", full: "Incidents & Grievances", icon: Receipt },
    ],
  },
  {
    heading: "Workforce & Field",
    items: [
      { id: "pcw-crm", label: "PCW Workforce", full: "PCW Workforce CRM", icon: Users },
      { id: "scheduling", label: "Scheduling", full: "Shift Scheduler, Sessions & Payroll", icon: CalendarClock },
      { id: "evv", label: "Sandata EVV", full: "Sandata EVV Console", icon: MapPin },
      { id: "portals", label: "Portals", full: "Client, PCW & RN Field Portals", icon: Smartphone },
      { id: "contacts", label: "Contacts", full: "360° Contacts Directory", icon: Building2 },
      { id: "npi", label: "NPI Registry", full: "CMS NPPES NPI Registry", icon: Stethoscope },
    ],
  },
  {
    heading: "Revenue & PA",
    items: [
      { id: "forwardhealth-eligibility", label: "Eligibility", full: "ForwardHealth Eligibility (270/271)", icon: ShieldCheck },
      { id: "prior-auth", label: "Prior Auth", full: "Prior Authorization Queue", icon: ClipboardCheck },
      { id: "pa-copilot", label: "PA Copilot", full: "AI Prior Auth Copilot", icon: Sparkles },
      { id: "submitted-pas", label: "Submitted PAs", full: "Submitted Prior Authorizations", icon: ClipboardCheck },
      { id: "care-maximizer", label: "Care Maximizer", full: "Care Maximizer & 271", icon: Calculator },
      { id: "billing", label: "837P Billing", full: "837P Billing, Claims & 835 ERA", icon: DollarSign },
    ],
  },
  {
    heading: "Communications",
    items: [
      { id: "email", label: "Email", full: "Agency HIPAA Email", icon: Mail },
      { id: "fax", label: "Fax Center", full: "SRFax HIPAA Fax Center", icon: Printer },
      { id: "voip", label: "Phone & SMS", full: "Agency VoIP Phone & SMS", icon: Phone },
      { id: "interoffice", label: "Team Chat", full: "Interoffice Team Chat", icon: MessageSquare },
    ],
  },
  {
    heading: "Forms & Compliance",
    items: [
      { id: "fh-forms", label: "State Forms", full: "ForwardHealth Forms Catalog", icon: ClipboardCheck },
      { id: "forms", label: "Forms Studio", full: "Fillable Forms & Autofill Studio", icon: ClipboardCheck },
      { id: "release-of-information", label: "Release of Info", full: "Hospital HIPAA ROI (F-82009)", icon: Building2 },
      { id: "esign", label: "e-Sign & PDFs", full: "e-Signature & Sealed PDFs", icon: FileSignature },
      { id: "files", label: "File Vault", full: "SHA-256 Document Vault", icon: FolderOpen },
      { id: "compliance", label: "Compliance", full: "Exclusions, BID Gate, RN & ROI", icon: BadgeCheck },
      { id: "audit", label: "Audit & QA", full: "Audit, DQA Binder & Supervision QA", icon: ShieldCheck },
    ],
  },
  {
    heading: "AI & Governance",
    items: [
      { id: "generative-ui", label: "Generative UI", full: "Generative UI Studio", icon: Sparkles },
      { id: "integrity-pilot", label: "Integrity Pilot", full: "Integrity Protocol Pilot", icon: ShieldCheck },
      { id: "cortex-telemetry", label: "Cortex", full: "Cortex Provenance Telemetry", icon: Activity },
      { id: "artifacts", label: "Artifacts", full: "Saved OpenUI Artifacts", icon: Bookmark },
      { id: "playground", label: "Playground", full: "OpenUI Studio Playground", icon: Code2 },
      { id: "system-admin", label: "System Admin", full: "System Admin, Agents & Logs", icon: Server },
    ],
  },
];

export const NAV_MODULES: Array<NavModule & { section: string }> =
  NAV_SECTIONS.flatMap((section) =>
    section.items.map((item) => ({ ...item, section: section.heading })),
  );

export function findNavModule(view: AgencyView): (NavModule & { section: string }) | undefined {
  return NAV_MODULES.find((m) => m.id === view);
}
