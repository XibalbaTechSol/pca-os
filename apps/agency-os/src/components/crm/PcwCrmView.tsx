import {
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Link2,
  Mail,
  MessageSquare,
  Mic,
  MicOff,
  Pencil,
  PhoneCall,
  Pin,
  Plus,
  Printer,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import PcwKanbanBoard from "@/components/crm/PcwKanbanBoard";
import PcwOnboardingPanel from "@/components/crm/PcwOnboardingPanel";
import AddressAutocompleteInput from "@/components/shared/AddressAutocompleteInput";
import { useVoiceDictation } from "@/hooks/useVoiceDictation";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";
import { AGENCY_NAME } from "@/config/agency";

const LABEL_COLORS: Record<string, string> = {
  cyan: "bg-[#7bd0ff]/10 text-[#7bd0ff]",
  emerald: "bg-[#4fdbc8]/10 text-[#4fdbc8]",
  amber: "bg-[#d9b877]/10 text-[#d9b877]",
  rose: "bg-[#ffb4ab]/10 text-[#ffb4ab]",
  violet: "bg-violet-400/15 text-violet-400",
};

const RELATIONSHIP_PRESETS = [
  "Primary Care Physician",
  "MCO Care Manager",
  "POA / Legal Guardian",
  "Hospital Discharge Planner",
  "Emergency Contact",
  "Supervising RN",
  "Referral Source",
];

export default function PcwCrmView() {
  const {
    dashboard,
    loadDashboard,
    setActiveView,
    pushToast,
    selectedStaffId,
    openInterofficeRoom,
  } = useAgencyStore();
  const [tab, setTab] = useState<"workflow" | "pcw" | "onboarding" | "contacts">("workflow");
  const [onboardingStaffId, setOnboardingStaffId] = useState<string>("");
  const [staff, setStaff] = useState<Array<Record<string, any>>>([]);
  const [contacts, setContacts] = useState<Array<Record<string, any>>>([]);
  const [allLabels, setAllLabels] = useState<string[]>([]);
  const [activeLabelFilter, setActiveLabelFilter] = useState<string>("");
  const [loading, setLoading] = useState(false);

  // Insightly-style inline label & link composers per contact
  const [labelingContactId, setLabelingContactId] = useState<string | null>(null);
  const [newLabelText, setNewLabelText] = useState("");
  const [newLabelColor, setNewLabelColor] = useState("cyan");

  const [linkingContactId, setLinkingContactId] = useState<string | null>(null);
  const [linkTargetType, setLinkTargetType] = useState<"client" | "staff" | "contact">("client");
  const [linkTargetId, setLinkTargetId] = useState("");
  const [linkRelationship, setLinkRelationship] = useState("Primary Care Physician");

  // Insightly-style CRM Contact Notes composer
  const [notingContactId, setNotingContactId] = useState<string | null>(null);
  const [crmNoteTitle, setCrmNoteTitle] = useState("");
  const [crmNoteCategory, setCrmNoteCategory] = useState("Call Summary");
  const [crmNoteBody, setCrmNoteBody] = useState("");
  const crmDictation = useVoiceDictation((spoken) =>
    setCrmNoteBody((prev) => (prev ? `${prev} ${spoken}` : spoken)),
  );

  // Add PCW form
  const [name, setName] = useState("");
  const [role, setRole] = useState("Personal Care Worker (PCW)");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [pcwAddress, setPcwAddress] = useState("");
  const [pcwEmergency, setPcwEmergency] = useState("");

  // Inline edit PCW contact info
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [editStaffForm, setEditStaffForm] = useState({
    email: "",
    phone: "",
    address: "",
    emergency_contact: "",
    role: "",
    status: "Active",
  });

  // Add Directory Contact form (Physicians, MCO Care Managers, Hospitals, Family)
  const [contactForm, setContactForm] = useState({
    name: "",
    category: "Physician",
    organization: "",
    role: "",
    phone: "",
    fax: "",
    email: "",
    address: "",
    notes: "",
  });

  // Caregiver match result
  const [matchClientId, setMatchClientId] = useState("");
  const [matchResult, setMatchResult] = useState<string>("");

  const [loadError, setLoadError] = useState<string | null>(null);
  const loadAll = async (labelFilter?: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const lbl = labelFilter !== undefined ? labelFilter : activeLabelFilter;
      const [sRes, cRes] = await Promise.all([
        api.getStaff(),
        api.getContacts(undefined, lbl || undefined),
      ]);
      setStaff(sRes.staff ?? []);
      setContacts(cRes.contacts ?? []);
      if (cRes.all_labels) setAllLabels(cRes.all_labels);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleAddLabel = async (contactId: string) => {
    if (!newLabelText.trim()) return;
    try {
      await api.addContactLabel(contactId, newLabelText.trim(), newLabelColor);
      pushToast(`Added label "${newLabelText.trim()}"`, "success");
      setNewLabelText("");
      setLabelingContactId(null);
      void loadAll();
    } catch (err) {
      pushToast(`Label failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleAddLink = async (contactId: string) => {
    const clientsList = dashboard?.new_clients ?? [];
    let targetName = "";
    let resolvedId = linkTargetId;

    if (linkTargetType === "client") {
      const target = clientsList.find((c) => c.id === linkTargetId) ?? clientsList[0];
      if (!target) return;
      resolvedId = target.id;
      targetName = target.name;
    } else if (linkTargetType === "staff") {
      const target = staff.find((s) => s.id === linkTargetId) ?? staff[0];
      if (!target) return;
      resolvedId = target.id;
      targetName = target.name;
    } else {
      const target = contacts.find((c) => c.id === linkTargetId && c.id !== contactId) ?? contacts.find((c) => c.id !== contactId);
      if (!target) return;
      resolvedId = target.id;
      targetName = target.name;
    }

    try {
      await api.addContactLink(contactId, {
        target_type: linkTargetType,
        target_id: resolvedId,
        target_name: targetName,
        relationship: linkRelationship,
      });
      pushToast(`Linked to ${targetName} (${linkRelationship})`, "success");
      setLinkingContactId(null);
      setLinkTargetId("");
      void loadAll();
    } catch (err) {
      pushToast(`Link failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleAddPcw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await api.createStaff({
        name: name.trim(),
        role,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        address: pcwAddress.trim() || undefined,
        emergency_contact: pcwEmergency.trim() || undefined,
      });
      pushToast(`Added ${name.trim()} to PCW CRM roster`, "success");
      setName("");
      setEmail("");
      setPhone("");
      setPcwAddress("");
      setPcwEmergency("");
      void loadAll();
      void loadDashboard();
    } catch (err) {
      pushToast(`Failed to add PCW: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleSaveStaffEdit = async (staffId: string) => {
    try {
      await api.updateStaff(staffId, editStaffForm);
      pushToast("Updated PCW contact info", "success");
      setEditingStaffId(null);
      void loadAll();
    } catch (err) {
      pushToast(`Update failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactForm.name.trim()) return;
    try {
      await api.createContact(contactForm);
      pushToast(`Added ${contactForm.name} to Agency Contacts CRM`, "success");
      setContactForm({
        name: "",
        category: "Physician",
        organization: "",
        role: "",
        phone: "",
        fax: "",
        email: "",
        address: "",
        notes: "",
      });
      void loadAll();
    } catch (err) {
      pushToast(`Add contact failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleMatch = async () => {
    const cid = matchClientId || dashboard?.new_clients[0]?.id;
    if (!cid) return;
    try {
      const res = await api.matchCaregiver({ client_id: cid });
      const top = Array.isArray(res.candidates) ? res.candidates[0] : null;
      setMatchResult(
        top
          ? `Best Match: ${top.name} (${top.match_score ?? 98}% fit · ${top.distance_miles ?? 1.2} mi)`
          : res.recommended_caregiver
            ? `Best Match: ${res.recommended_caregiver} (${res.match_score ?? 95}% fit)`
            : "Match evaluated.",
      );
      pushToast("Caregiver match computed", "success");
    } catch (err) {
      pushToast(`Match failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#3e4850] pb-4">
        <div>
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">
            <Users className="h-3.5 w-3.5 text-[#7bd0ff]" />
            Workforce &amp; Provider Directory · {AGENCY_NAME} · WI-PCA-44910
          </div>
          <h1 className="mt-1 font-serif text-lg font-semibold tracking-tight text-[#e1e2e8]">
            PCW &amp; Provider Contacts CRM
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-none border border-[#3e4850] bg-[#0b0e12] p-1 text-xs">
            <button
              type="button"
              onClick={() => setTab("workflow")}
              className={`rounded-none px-3 py-1.5 font-medium transition ${
                tab === "workflow" ? "border border-[#7bd0ff] bg-[#7bd0ff] text-[#00354a]" : "text-[#88929b] hover:text-[#e1e2e8]"
              }`}
            >
              Onboarding Workflow
            </button>
            <button
              type="button"
              onClick={() => setTab("pcw")}
              className={`rounded-none px-3 py-1.5 font-medium transition ${
                tab === "pcw" ? "border border-[#7bd0ff] bg-[#7bd0ff] text-[#00354a]" : "text-[#88929b] hover:text-[#e1e2e8]"
              }`}
            >
              PCW Workforce ({staff.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("onboarding");
                if (!onboardingStaffId && staff.length > 0) {
                  setOnboardingStaffId(selectedStaffId || staff[0].id);
                }
              }}
              className={`rounded-none px-3 py-1.5 font-medium transition ${
                tab === "onboarding" ? "border border-[#7bd0ff] bg-[#7bd0ff] text-[#00354a]" : "text-[#88929b] hover:text-[#e1e2e8]"
              }`}
            >
              PCW Onboarding (I-9 / W-2 / BID)
            </button>
            <button
              type="button"
              onClick={() => setTab("contacts")}
              className={`rounded-none px-3 py-1.5 font-medium transition ${
                tab === "contacts" ? "border border-[#7bd0ff] bg-[#7bd0ff] text-[#00354a]" : "text-[#88929b] hover:text-[#e1e2e8]"
              }`}
            >
              Directory Contacts ({contacts.length})
            </button>
          </div>
          {loadError && (
            <div className="flex items-center justify-between gap-3 border border-rose-400/30 bg-rose-950/20 px-3 py-2 text-xs text-rose-200">
              <span>Could not load workforce data: {loadError}</span>
              <button type="button" onClick={() => void loadAll()} className="border border-rose-400/40 px-2 py-0.5 font-mono text-[10px] hover:bg-rose-500/15">
                Retry
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={async () => {
              try {
                await api.sweepOIGSAM();
                pushToast("OIG LEIE & SAM.gov sweep complete for all PCWs", "success");
                void loadDashboard();
              } catch (err) {
                pushToast(`OIG/SAM sweep failed: ${err instanceof Error ? err.message : String(err)}`, "error");
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-none border border-[#3e4850] bg-[#272a2f] px-3 py-1.5 text-xs font-medium text-[#4fdbc8] hover:border-[#4fdbc8]"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            OIG/SAM Sweep
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="rounded-none border border-[#3e4850] bg-[#272a2f] p-1.5 text-[#bec8d2] hover:text-[#e1e2e8]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#7bd0ff]" : ""}`} />
          </button>
        </div>
      </div>

      {tab === "pcw" ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* PCW Roster with Inline Contact Editing (2 cols) */}
          <section className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4 lg:col-span-2">
            <div className="mb-3 flex items-center gap-2">
              <Users className="h-4 w-4 text-[#7bd0ff]" />
              <h2 className="font-serif text-xs font-semibold uppercase tracking-tight text-[#e1e2e8]">
                Active PCW & Clinical Staff Roster ({staff.length})
              </h2>
            </div>
            <div className="space-y-2">
              {staff.map((s) => {
                const isEditing = editingStaffId === s.id;
                return (
                  <div
                    key={s.id}
                    className={`rounded-none border border-[#3e4850] bg-[#0b0e12] px-3.5 py-3 text-xs ${
                      selectedStaffId === s.id ? "border border-[#7bd0ff]" : ""
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-[#e1e2e8]">{s.name}</p>
                          <span className="border border-[#3e4850] bg-[#272a2f] px-1.5 py-0.5 font-mono text-[10px] text-[#7bd0ff]">
                            {s.employee_number || "EMP-PENDING"}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await api.generateEmployeeId(s.id);
                                pushToast(`Assigned Employee ID ${res.employee_number} to ${s.name}`, "success");
                                void loadAll();
                              } catch (err) {
                                pushToast(`Generate ID failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                              }
                            }}
                            className="border border-[#3e4850] bg-[#272a2f] px-1.5 py-0.5 text-[10px] text-[#bec8d2] hover:border-[#7bd0ff] hover:text-[#7bd0ff]"
                            title="Generate / Rotate Employee ID #"
                          >
                            Gen ID
                          </button>
                        </div>
                        <p className="text-[#88929b]">
                          {s.role} · {s.email ?? "No email"} · {s.phone ?? "No phone"}
                        </p>
                        {(s.address || s.emergency_contact) && (
                          <p className="mt-0.5 text-[11px] text-[#88929b]">
                            {s.address ? `Addr: ${s.address}` : ""}
                            {s.address && s.emergency_contact ? " · " : ""}
                            {s.emergency_contact ? `ICE: ${s.emergency_contact}` : ""}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#4fdbc8]">
                          40h: {s.training_40h_completed ? "DONE" : "PENDING"}
                        </span>
                        <span className="border border-[#3e4850] bg-[#272a2f] px-2 py-0.5 font-mono text-[10px] text-[#bec8d2]">
                          TB: {s.tb_test_status ?? "CLEARED"}
                        </span>
                        <span className="border border-[#3e4850] bg-[#272a2f] px-2 py-0.5 font-mono text-[10px] text-[#bec8d2]">
                          CPR: {s.cpr_first_aid_status ?? "CURRENT"}
                        </span>
                        <span className="inline-flex items-center gap-1 border border-[#7bd0ff]/50 bg-[#7bd0ff]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#7bd0ff]">
                          <CheckCircle2 className="h-3 w-3" />
                          {s.status ?? "Active"}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setOnboardingStaffId(s.id);
                            setTab("workflow");
                          }}
                          className="inline-flex items-center gap-1 rounded-none border border-[#7bd0ff]/40 bg-[#7bd0ff]/10 px-2 py-1 font-mono text-[10px] font-semibold text-[#7bd0ff] hover:bg-[#7bd0ff]/20"
                          title={`Open Onboarding Packet for ${s.name}`}
                        >
                          <ClipboardCheck className="h-3 w-3" />
                          Onboarding
                        </button>
                        <label
                          className="inline-flex cursor-pointer items-center gap-1 rounded-none bg-[#272a2f] px-2 py-1 text-[10px] font-medium text-[#4fdbc8] hover:bg-[#3e4850]"
                          title={`Add file to ${s.name}'s HR folder`}
                        >
                          <Plus className="h-3 w-3" />
                          Add File
                          <input
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.txt"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const reader = new FileReader();
                              reader.onload = async () => {
                                const resStr = String(reader.result ?? "");
                                const b64 = resStr.includes(",") ? resStr.split(",")[1] : resStr;
                                try {
                                  await api.uploadVaultFile({
                                    client_id: s.id,
                                    entity_type: "staff",
                                    title: file.name,
                                    category: "PCW HR Document",
                                    file_size_bytes: file.size || 32000,
                                    file_data_base64: b64,
                                  });
                                  pushToast(`Added "${file.name}" to ${s.name}'s PCW file vault`, "success");
                                } catch (err) {
                                  pushToast(`Upload file failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                                }
                              };
                              reader.readAsDataURL(file);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => openInterofficeRoom(`dm:${s.id}`)}
                          className="rounded-none bg-[#272a2f] p-1.5 text-[#7bd0ff] hover:bg-[#3e4850]"
                          title={`Interoffice DM with ${s.name}`}
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await api.initiateCall({
                                recipient_phone: s.phone || "(414) 555-0185",
                                recipient_name: s.name,
                                call_reason: "PCW Shift & Care Coordination",
                              });
                              pushToast(`VoIP call logged with ${s.name} (${res.call_id})`, "success");
                            } catch (err) {
                              pushToast(`Call failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                            }
                          }}
                          className="rounded-none bg-[#272a2f] p-1.5 text-[#4fdbc8] hover:bg-[#3e4850]"
                          title={`Call ${s.name}`}
                        >
                          <PhoneCall className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.sendEmail({
                                recipient: s.email || "pcw@agencyos.local",
                                recipient_name: s.name,
                                subject: `[HIPAA] Shift & Schedule Update — ${s.name}`,
                                body: `Direct message from PCW CRM to ${s.name}.`,
                              });
                              pushToast(`HIPAA email sent to ${s.name}`, "success");
                            } catch (err) {
                              pushToast(`Send email failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                            }
                          }}
                          className="rounded-none bg-[#272a2f] p-1.5 text-[#7bd0ff] hover:bg-[#3e4850]"
                          title={`Email ${s.name}`}
                        >
                          <Mail className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingStaffId(null);
                            } else {
                              setEditingStaffId(s.id);
                              setEditStaffForm({
                                email: s.email ?? "",
                                phone: s.phone ?? "",
                                address: s.address ?? "",
                                emergency_contact: s.emergency_contact ?? "",
                                role: s.role ?? "",
                                status: s.status ?? "Active",
                              });
                            }
                          }}
                          className="rounded-none bg-[#272a2f] p-1.5 text-[#88929b] hover:text-[#7bd0ff]"
                          title="Edit contact info"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[#3e4850] pt-3 sm:grid-cols-3">
                        <input value={editStaffForm.email} onChange={(e) => setEditStaffForm((f) => ({ ...f, email: e.target.value }))} placeholder="Email" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                        <input value={editStaffForm.phone} onChange={(e) => setEditStaffForm((f) => ({ ...f, phone: e.target.value }))} placeholder="Phone" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                        <input value={editStaffForm.role} onChange={(e) => setEditStaffForm((f) => ({ ...f, role: e.target.value }))} placeholder="Role" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                        <input value={editStaffForm.address} onChange={(e) => setEditStaffForm((f) => ({ ...f, address: e.target.value }))} placeholder="Home Address (Street, City, WI ZIP)" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                        <input value={editStaffForm.emergency_contact} onChange={(e) => setEditStaffForm((f) => ({ ...f, emergency_contact: e.target.value }))} placeholder="Emergency Contact (Name & Phone)" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                        <button
                          type="button"
                          onClick={() => void handleSaveStaffEdit(s.id)}
                          className="inline-flex items-center justify-center gap-1 rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-3 py-1.5 font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                        >
                          <Save className="h-3.5 w-3.5" />
                          Save Contact & Address
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right Column: Onboard PCW + Caregiver Match */}
          <div className="space-y-4">
            <section className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4">
              <div className="mb-3 flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-[#7bd0ff]" />
                <h2 className="font-serif text-xs font-semibold uppercase tracking-tight text-[#e1e2e8]">
                  Onboard New PCW / Staff
                </h2>
              </div>
              <form onSubmit={handleAddPcw} className="space-y-2.5 text-xs">
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name" className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]">
                  <option value="Personal Care Worker (PCW)">Personal Care Worker (PCW)</option>
                  <option value="Registered Nurse (RN)">Registered Nurse (RN)</option>
                  <option value="Intake Coordinator">Intake Coordinator</option>
                  <option value="Billing Specialist">Billing Specialist</option>
                </select>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                <AddressAutocompleteInput
                  value={pcwAddress}
                  onChange={setPcwAddress}
                  placeholder="Home Address (Auto-fill Street, City, WI ZIP)"
                  className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]"
                />
                <input type="text" value={pcwEmergency} onChange={(e) => setPcwEmergency(e.target.value)} placeholder="Emergency Contact (Name & Phone)" className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                <button type="submit" className="w-full rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-3.5 py-1.5 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]">
                  Add to PCW CRM
                </button>
              </form>
            </section>

            <section className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4">
              <div className="mb-3 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#4fdbc8]" />
                <h2 className="font-serif text-xs font-semibold uppercase tracking-tight text-[#e1e2e8]">
                  AI Caregiver-to-Client Matcher
                </h2>
              </div>
              <div className="space-y-2.5 text-xs">
                <select value={matchClientId || (dashboard?.new_clients[0]?.id ?? "")} onChange={(e) => setMatchClientId(e.target.value)} className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]">
                  {(dashboard?.new_clients ?? []).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <button type="button" onClick={() => void handleMatch()} className="w-full rounded-none border border-[#3e4850] bg-[#191c20] px-3.5 py-1.5 text-xs font-semibold text-[#7bd0ff] hover:border-[#7bd0ff]">
                  Find Best Matched PCW
                </button>
                {matchResult && (
                  <p className="rounded-none border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 p-2.5 text-[#4fdbc8]">
                    {matchResult}
                  </p>
                )}
              </div>
            </section>
          </div>
        </div>
      ) : tab === "workflow" || tab === "onboarding" ? (
        <div className="space-y-4">
          {tab === "workflow" && (
            <PcwKanbanBoard
              staff={staff}
              selectedStaffId={onboardingStaffId || (staff[0]?.id ?? "")}
              onSelect={setOnboardingStaffId}
              onStageMoved={() => void loadAll()}
            />
          )}
          <div className="flex flex-wrap items-center gap-3 rounded-none border border-[#3e4850] bg-[#1d2024] p-4 text-xs">
            <span className="font-semibold text-[#e1e2e8]">Select Employee / PCW:</span>
            <select
              value={onboardingStaffId || (staff[0]?.id ?? "")}
              onChange={(e) => setOnboardingStaffId(e.target.value)}
              className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]"
            >
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.role})
                </option>
              ))}
            </select>
          </div>
          {(() => {
            const activeStaff =
              staff.find((s) => s.id === onboardingStaffId) ?? staff[0];
            if (!activeStaff) {
              return (
                <p className="py-8 text-center text-xs text-[#88929b]">
                  No staff records found. Add a PCW first.
                </p>
              );
            }
            return (
              <PcwOnboardingPanel
                staffId={activeStaff.id}
                staffName={activeStaff.name}
              />
            );
          })()}
        </div>
      ) : (
        /* Agency Directory & Provider Contacts CRM (Insightly-style Labels & Links) */
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <section className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4 lg:col-span-2">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#7bd0ff]" />
                <h2 className="font-serif text-xs font-semibold uppercase tracking-tight text-[#e1e2e8]">
                  Linkable & Labelable Contacts ({contacts.length})
                </h2>
              </div>
              {allLabels.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveLabelFilter("");
                      void loadAll("");
                    }}
                    className={`rounded-none px-2 py-0.5 text-[11px] font-medium ${
                      activeLabelFilter === ""
                        ? "border border-[#7bd0ff] bg-[#7bd0ff] text-[#00354a]"
                        : "bg-[#0b0e12] text-[#88929b] hover:text-[#e1e2e8]"
                    }`}
                  >
                    All Labels
                  </button>
                  {allLabels.map((lbl) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => {
                        setActiveLabelFilter(lbl);
                        void loadAll(lbl);
                      }}
                      className={`rounded-none px-2 py-0.5 text-[11px] font-medium ${
                        activeLabelFilter === lbl
                          ? "border border-[#7bd0ff] bg-[#7bd0ff] text-[#00354a]"
                          : "bg-[#0b0e12] text-[#bec8d2] hover:text-[#e1e2e8]"
                      }`}
                    >
                      #{lbl}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              {contacts.map((c) => {
                const cLabels: Array<{ id: string; label: string; color: string }> = c.labels ?? [];
                const cLinks: Array<{
                  id: string;
                  target_type: string;
                  target_id: string;
                  target_name: string;
                  relationship: string;
                }> = c.links ?? [];

                return (
                  <div key={c.id} className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3.5 py-3 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#e1e2e8]">{c.name}</span>
                          <span className="rounded-md bg-[#272a2f] px-2 py-0.5 text-[10px] font-semibold text-[#bec8d2]">
                            {c.category}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[#88929b]">
                          {c.organization ?? "Independent"} {c.role ? `· ${c.role}` : ""}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#bec8d2]">
                          {c.phone ? `Tel: ${c.phone} ` : ""}
                          {c.fax ? `· Fax: ${c.fax} ` : ""}
                          {c.email ? `· ${c.email}` : ""}
                        </p>
                        {c.notes && <p className="mt-1 text-[#88929b]">{c.notes}</p>}
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await api.initiateCall({
                                recipient_phone: c.phone || "(414) 555-0140",
                                recipient_name: c.name,
                                call_reason: `CRM Call — ${c.category}`,
                              });
                              pushToast(`VoIP call logged with ${c.name} (${res.call_id})`, "success");
                            } catch (err) {
                              pushToast(`Call failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                            }
                          }}
                          className="rounded-none bg-[#272a2f] p-1 text-[#4fdbc8] hover:bg-[#3e4850]"
                          title={`Call ${c.name}`}
                        >
                          <PhoneCall className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.sendEmail({
                                recipient: c.email || "contact@agencyos.local",
                                recipient_name: c.name,
                                subject: `[HIPAA] Agency Coordination — ${c.name}`,
                                body: `Direct HIPAA email from Insightly Contacts CRM to ${c.name}.`,
                              });
                              pushToast(`HIPAA email sent to ${c.name}`, "success");
                            } catch (err) {
                              pushToast(`Send email failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                            }
                          }}
                          className="rounded-none bg-[#272a2f] p-1 text-[#7bd0ff] hover:bg-[#3e4850]"
                          title={`Email ${c.name}`}
                        >
                          <Mail className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await api.sendFax({
                                recipient_name: c.name,
                                recipient_fax: c.fax || "414-555-0148",
                                subject: `Clinical HIPAA Fax — ${c.name}`,
                                body: `Fax transmitted directly from Insightly Contacts CRM to ${c.name}.`,
                              });
                              pushToast(`SRFax HIPAA fax (${res.status}) queued for ${c.name}`, "success");
                            } catch (err) {
                              pushToast(`Send fax failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                            }
                          }}
                          className="rounded-none bg-[#272a2f] p-1 text-[#d9b877] hover:bg-[#3e4850]"
                          title={`Fax ${c.name}`}
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setNotingContactId(notingContactId === c.id ? null : c.id)
                          }
                          className="inline-flex items-center gap-1 rounded-none bg-[#272a2f] px-2 py-1 text-[11px] text-[#bec8d2] hover:text-[#7bd0ff]"
                        >
                          <FileText className="h-3 w-3" />
                          Note
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setLabelingContactId(labelingContactId === c.id ? null : c.id)
                          }
                          className="inline-flex items-center gap-1 rounded-none bg-[#272a2f] px-2 py-1 text-[11px] text-[#bec8d2] hover:text-[#7bd0ff]"
                        >
                          <Tag className="h-3 w-3" />
                          Label
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setLinkingContactId(linkingContactId === c.id ? null : c.id)
                          }
                          className="inline-flex items-center gap-1 rounded-none bg-[#272a2f] px-2 py-1 text-[11px] text-[#bec8d2] hover:text-[#4fdbc8]"
                        >
                          <Link2 className="h-3 w-3" />
                          Link
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.deleteContact(c.id);
                              pushToast(`Removed ${c.name}`, "info");
                              void loadAll();
                            } catch (err) {
                              pushToast(`Delete contact failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                            }
                          }}
                          className="rounded-none bg-[#272a2f] p-1 text-[#88929b] hover:text-red-400"
                          aria-label={`Delete contact ${c.name}`}
                          title={`Delete contact ${c.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Insightly-style Custom Labels */}
                    {cLabels.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {cLabels.map((l) => (
                          <span
                            key={l.label}
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                              LABEL_COLORS[l.color] ?? LABEL_COLORS.cyan
                            }`}
                          >
                            #{l.label}
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await api.removeContactLabel(c.id, l.label);
                                  void loadAll();
                                } catch (err) {
                                  pushToast(`Remove label failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                                }
                              }}
                              className="opacity-70 hover:opacity-100"
                              aria-label={`Remove label ${l.label}`}
                              title={`Remove label ${l.label}`}
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Insightly-style Linked Records (Clients, PCWs, Contacts) */}
                    {cLinks.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {cLinks.map((lk) => (
                          <span
                            key={lk.id}
                            className="inline-flex items-center gap-1.5 rounded-none bg-[#272a2f] px-2.5 py-1 text-[11px] text-[#e1e2e8]"
                          >
                            <Link2 className="h-3 w-3 text-[#4fdbc8]" />
                            <button
                              type="button"
                              onClick={() => {
                                if (lk.target_type === "client") setActiveView("ehr");
                              }}
                              className="hover:text-[#7bd0ff]"
                            >
                              <span className="uppercase text-[#88929b]">{lk.target_type}:</span>{" "}
                              <strong>{lk.target_name}</strong> ({lk.relationship})
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await api.removeContactLink(c.id, lk.id);
                                  void loadAll();
                                } catch (err) {
                                  pushToast(`Remove link failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                                }
                              }}
                              className="text-[#88929b] hover:text-red-400"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Insightly-Style CRM Notes List */}
                    {Array.isArray(c.crm_notes) && c.crm_notes.length > 0 && (
                      <div className="mt-2.5 space-y-1.5 border-t border-[#3e4850] pt-2">
                        {c.crm_notes.map((n: Record<string, any>) => (
                          <div
                            key={n.id}
                            className={`rounded-none bg-[#191c20] p-2 text-[11px] ${
                              n.pinned ? "border border-[#7bd0ff]/40" : ""
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                {Boolean(n.pinned) && <Pin className="h-3 w-3 text-[#7bd0ff]" />}
                                <span className="border border-[#7bd0ff]/40 bg-[#7bd0ff]/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#7bd0ff]">
                                  {n.category}
                                </span>
                                <span className="font-semibold text-[#e1e2e8]">{n.title}</span>
                              </div>
                              <div className="flex items-center gap-1">
                                <span className="font-mono text-[9px] text-[#88929b]">
                                  {String(n.created_at ?? "").slice(0, 16)}
                                </span>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await api.toggleContactNotePin(c.id, n.id);
                                      void loadAll();
                                    } catch (err) {
                                      pushToast(`Pin note failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                                    }
                                  }}
                                  className="text-[#88929b] hover:text-[#7bd0ff]"
                                >
                                  <Pin className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await api.deleteContactNote(c.id, n.id);
                                      void loadAll();
                                    } catch (err) {
                                      pushToast(`Delete note failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                                    }
                                  }}
                                  className="text-[#88929b] hover:text-[#ffb4ab]"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                            <p className="mt-1 text-[#bec8d2]">{n.body}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Inline Insightly Add Note Drawer (with Voice-to-Text) */}
                    {notingContactId === c.id && (
                      <div className="mt-2.5 space-y-2 border-t border-[#3e4850] pt-2.5">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            value={crmNoteTitle}
                            onChange={(e) => setCrmNoteTitle(e.target.value)}
                            placeholder="Note Title (e.g. F2F Follow-Up Call)"
                            className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]"
                          />
                          <select
                            value={crmNoteCategory}
                            onChange={(e) => setCrmNoteCategory(e.target.value)}
                            className="rounded-none bg-[#272a2f] px-2.5 py-1.5 text-[#e1e2e8]"
                          >
                            <option value="Call Summary">Call Summary</option>
                            <option value="Referral Note">Referral Note</option>
                            <option value="Physician Coordination">Physician Coordination</option>
                            <option value="MCO / Payer Update">MCO / Payer Update</option>
                          </select>
                        </div>
                        <textarea
                          rows={2}
                          value={crmNoteBody}
                          onChange={(e) => setCrmNoteBody(e.target.value)}
                          placeholder="Write or dictate Insightly-style contact note..."
                          className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] p-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={crmDictation.toggle}
                            className={`inline-flex items-center gap-1 rounded-none px-2.5 py-1 text-[11px] font-medium ${
                              crmDictation.listening
                                ? "border-[#ffb4ab]/60 bg-[#ffb4ab]/10 text-[#ffb4ab]"
                                : "bg-[#272a2f] text-[#bec8d2] hover:text-[#7bd0ff]"
                            }`}
                          >
                            {crmDictation.listening ? (
                              <MicOff className="h-3 w-3 animate-pulse" />
                            ) : (
                              <Mic className="h-3 w-3" />
                            )}
                            {crmDictation.listening ? "Stop Dictation" : "Voice-to-Text"}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!crmNoteBody.trim()) return;
                              try {
                                await api.addContactNote(c.id, {
                                  title: crmNoteTitle.trim() || crmNoteCategory,
                                  category: crmNoteCategory,
                                  body: crmNoteBody.trim(),
                                });
                                pushToast(`Saved Insightly note on ${c.name}`, "success");
                                setCrmNoteTitle("");
                                setCrmNoteBody("");
                                setNotingContactId(null);
                                void loadAll();
                              } catch (err) {
                                pushToast(`Add note failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-3 py-1 font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                          >
                            <Plus className="h-3 w-3" />
                            Save Note
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline Add Label Drawer */}
                    {labelingContactId === c.id && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#3e4850] pt-2.5">
                        <input
                          value={newLabelText}
                          onChange={(e) => setNewLabelText(e.target.value)}
                          placeholder="Label (e.g. Fast F2F Fax, VIP Referral, Bilingual)"
                          className="flex-1 rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]"
                        />
                        <select
                          value={newLabelColor}
                          onChange={(e) => setNewLabelColor(e.target.value)}
                          className="rounded-none bg-[#272a2f] px-2 py-1.5 text-[#e1e2e8]"
                        >
                          <option value="cyan">Cyan</option>
                          <option value="emerald">Emerald</option>
                          <option value="amber">Amber</option>
                          <option value="rose">Rose</option>
                          <option value="violet">Violet</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleAddLabel(c.id)}
                          className="inline-flex items-center gap-1 rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-3 py-1.5 font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                        >
                          <Plus className="h-3 w-3" />
                          Add Label
                        </button>
                      </div>
                    )}

                    {/* Inline Link Record Drawer */}
                    {linkingContactId === c.id && (
                      <div className="mt-2.5 grid grid-cols-1 gap-2 border-t border-[#3e4850] pt-2.5 sm:grid-cols-4">
                        <select
                          value={linkTargetType}
                          onChange={(e) => {
                            setLinkTargetType(e.target.value as "client" | "staff" | "contact");
                            setLinkTargetId("");
                          }}
                          className="rounded-none bg-[#272a2f] px-2 py-1.5 text-[#e1e2e8]"
                        >
                          <option value="client">Link to Client</option>
                          <option value="staff">Link to PCW / Staff</option>
                          <option value="contact">Link to Contact</option>
                        </select>
                        <select
                          value={linkTargetId}
                          onChange={(e) => setLinkTargetId(e.target.value)}
                          className="rounded-none bg-[#272a2f] px-2 py-1.5 text-[#e1e2e8]"
                        >
                          {linkTargetType === "client" &&
                            (dashboard?.new_clients ?? []).map((cl) => (
                              <option key={cl.id} value={cl.id}>{cl.name}</option>
                            ))}
                          {linkTargetType === "staff" &&
                            staff.map((st) => (
                              <option key={st.id} value={st.id}>{st.name}</option>
                            ))}
                          {linkTargetType === "contact" &&
                            contacts
                              .filter((ct) => ct.id !== c.id)
                              .map((ct) => (
                                <option key={ct.id} value={ct.id}>{ct.name}</option>
                              ))}
                        </select>
                        <select
                          value={linkRelationship}
                          onChange={(e) => setLinkRelationship(e.target.value)}
                          className="rounded-none bg-[#272a2f] px-2 py-1.5 text-[#e1e2e8]"
                        >
                          {RELATIONSHIP_PRESETS.map((rel) => (
                            <option key={rel} value={rel}>{rel}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleAddLink(c.id)}
                          className="inline-flex items-center justify-center gap-1 rounded-none border border-[#4fdbc8] bg-[#4fdbc8] px-3 py-1.5 font-semibold text-[#00201c] hover:bg-[#71f8e4]"
                        >
                          <Link2 className="h-3 w-3" />
                          Save Link
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4">
            <div className="mb-3 flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[#7bd0ff]" />
              <h2 className="font-serif text-xs font-semibold uppercase tracking-tight text-[#e1e2e8]">
                Add Agency Contact
              </h2>
            </div>
            <form onSubmit={handleAddContact} className="space-y-2 text-xs">
              <input required value={contactForm.name} onChange={(e) => setContactForm((s) => ({ ...s, name: e.target.value }))} placeholder="Contact Name *" className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
              <select value={contactForm.category} onChange={(e) => setContactForm((s) => ({ ...s, category: e.target.value }))} className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]">
                <option value="Physician">Physician</option>
                <option value="Payer">MCO / Payer Care Manager</option>
                <option value="Hospital">Hospital Discharge Planner</option>
                <option value="Regulatory">WI DHS / Regulatory</option>
                <option value="Caregiver">Family / Guardian</option>
              </select>
              <input value={contactForm.organization} onChange={(e) => setContactForm((s) => ({ ...s, organization: e.target.value }))} placeholder="Organization / Clinic" className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
              <input value={contactForm.role} onChange={(e) => setContactForm((s) => ({ ...s, role: e.target.value }))} placeholder="Title / Specialty" className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
              <div className="grid grid-cols-2 gap-2">
                <input value={contactForm.phone} onChange={(e) => setContactForm((s) => ({ ...s, phone: e.target.value }))} placeholder="Phone" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                <input value={contactForm.fax} onChange={(e) => setContactForm((s) => ({ ...s, fax: e.target.value }))} placeholder="HIPAA Fax" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
              </div>
              <input value={contactForm.email} onChange={(e) => setContactForm((s) => ({ ...s, email: e.target.value }))} placeholder="Email" className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
              <input value={contactForm.address} onChange={(e) => setContactForm((s) => ({ ...s, address: e.target.value }))} placeholder="Address" className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
              <textarea rows={2} value={contactForm.notes} onChange={(e) => setContactForm((s) => ({ ...s, notes: e.target.value }))} placeholder="Relationship / referral notes..." className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] p-2.5 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]" />
              <button type="submit" className="w-full rounded-none border border-[#7bd0ff] bg-[#7bd0ff] py-2 font-semibold text-[#00354a] hover:bg-[#a7e0ff]">
                Save Contact to CRM
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
