import {
  Calculator,
  ClipboardCheck,
  FileText,
  Hash,
  HeartPulse,
  Mail,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  Pill,
  Pin,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Stethoscope,
  Trash2,
  User,
  UserPlus,
  Video,
  X,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import AddressAutocompleteInput from "@/components/shared/AddressAutocompleteInput";
import { useVoiceDictation } from "@/hooks/useVoiceDictation";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

const NOTE_TYPES = [
  "Progress Note",
  "RN Supervisory",
  "Clinical Assessment",
  "Care Coordination",
  "Physician Order",
  "Family Contact",
];

export default function ClientEHRView() {
  const {
    loadPAWalkthrough,
    loadDashboard,
    setActiveView,
    selectedEhrClientId,
    pushToast,
  } = useAgencyStore();
  const [clients, setClients] = useState<Array<Record<string, any>>>([]);
  const [selectedId, setSelectedId] = useState<string>(selectedEhrClientId ?? "");
  const [detail, setDetail] = useState<Record<string, any> | null>(null);
  const [clientComms, setClientComms] = useState<Array<Record<string, any>>>([]);
  const [loading, setLoading] = useState(false);
  const [showNewClient, setShowNewClient] = useState(false);

  // Editable Contact Info & Care Team form
  const [contactForm, setContactForm] = useState({
    phone: "",
    address: "",
    emergency_contact: "",
    physician: "",
    payer_name: "",
    medicaid_id: "",
    assigned_rn: "",
    assigned_pcw: "",
    dob: "",
    status: "Active",
  });
  const [medicalProfile, setMedicalProfile] = useState({
    allergies: "",
    code_status: "Full Code",
    fall_risk: "Moderate",
    mobility_device: "Walker",
    diet_precautions: "Regular / Low Sodium",
    primary_pharmacy: "",
    hospital_preference: "",
    advance_directives: "On File",
    primary_icd10: "",
    clinical_history: "",
  });
  const [videoSession, setVideoSession] = useState<{
    room_id: string;
    session_url: string;
    session_type: string;
  } | null>(null);
  const [videoVisitType, setVideoVisitType] = useState(
    "60-Day RN Supervisory Visit (Wis. Admin. Code § DHS 105.17)",
  );
  const [newDx, setNewDx] = useState("");

  // New Client modal form
  const [newClient, setNewClient] = useState({
    name: "",
    dob: "",
    medicaid_id: "",
    phone: "",
    address: "",
    emergency_contact: "",
    physician: "",
    payer_name: "Wisconsin ForwardHealth",
    notes: "",
  });

  // Clinical Note composer
  const [noteType, setNoteType] = useState("Progress Note");
  const [noteAuthor, setNoteAuthor] = useState("Rachel Vance, RN");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [noteSearch, setNoteSearch] = useState("");
  const dictation = useVoiceDictation((spoken) =>
    setNoteBody((prev) => (prev ? `${prev} ${spoken}` : spoken)),
  );

  // Vitals form (matched to VitalsLogPayload)
  const [sysBp, setSysBp] = useState("124");
  const [diaBp, setDiaBp] = useState("78");
  const [hr, setHr] = useState("74");
  const [spo2, setSpo2] = useState("98");
  const [temp, setTemp] = useState("98.4");

  // Med pass form (matched to MedPassPayload)
  const [medName, setMedName] = useState("");
  const [medDose, setMedDose] = useState("Morning 08:00");

  const loadClients = async () => {
    setLoading(true);
    try {
      const res = await api.getEhrClients();
      const list = res.clients ?? [];
      setClients(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  const loadDetail = async (id: string) => {
    if (!id) return;
    try {
      const d = await api.getEhrClientDetail(id);
      setDetail(d);
      setContactForm({
        phone: d.phone ?? "",
        address: d.address ?? "",
        emergency_contact: d.emergency_contact ?? "",
        physician: d.physician ?? "",
        payer_name: d.payer_name ?? "",
        medicaid_id: d.medicaid_id ?? "",
        assigned_rn: d.assigned_rn ?? "",
        assigned_pcw: d.assigned_pcw ?? "",
        dob: d.dob ?? "",
        status: d.status ?? "Active",
      });
      const mp = d.medicalProfile ?? {};
      setMedicalProfile({
        allergies: mp.allergies ?? "NKDA",
        code_status: mp.code_status ?? "Full Code",
        fall_risk: mp.fall_risk ?? "Moderate",
        mobility_device: mp.mobility_device ?? "Walker",
        diet_precautions: mp.diet_precautions ?? "Regular / Low Sodium",
        primary_pharmacy: mp.primary_pharmacy ?? "",
        hospital_preference: mp.hospital_preference ?? "",
        advance_directives: mp.advance_directives ?? "On File",
        primary_icd10: mp.primary_icd10 ?? "",
        clinical_history: mp.clinical_history ?? "",
      });
      setVideoSession(null);
    } catch (err) {
      pushToast(`EHR load failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  useEffect(() => {
    void loadClients();
  }, []);

  useEffect(() => {
    if (selectedEhrClientId) {
      setSelectedId(selectedEhrClientId);
    }
  }, [selectedEhrClientId]);

  useEffect(() => {
    if (selectedId) {
      void loadDetail(selectedId);
      void api
        .getCommsLogs()
        .then((res) =>
          setClientComms(
            (res.communications ?? []).filter((c) => c.client_id === selectedId).slice(0, 6),
          ),
        )
        .catch(() => {});
    }
  }, [selectedId]);

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClient.name.trim()) return;
    try {
      const res = await api.createEhrClient(newClient);
      pushToast(`Created EHR chart for ${newClient.name}`, "success");
      setShowNewClient(false);
      setNewClient({
        name: "",
        dob: "",
        medicaid_id: "",
        phone: "",
        address: "",
        emergency_contact: "",
        physician: "",
        payer_name: "Wisconsin ForwardHealth",
        notes: "",
      });
      await loadClients();
      if (res.id) setSelectedId(res.id);
      void loadDashboard();
    } catch (err) {
      pushToast(`Create client failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleSaveContactInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    try {
      const updated = await api.updateEhrClient(selectedId, {
        ...contactForm,
        medical_profile: medicalProfile,
      });
      setDetail(updated);
      pushToast("Saved client contact info & medical profile", "success");
      void loadClients();
      void loadDashboard();
    } catch (err) {
      pushToast(`Save failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleGenerateMrn = async () => {
    if (!selectedId) return;
    try {
      const res = await api.generateMrn(selectedId);
      pushToast(`Generated MRN ${res.mrn}`, "success");
      void loadDetail(selectedId);
    } catch (err) {
      pushToast(`MRN generation failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleStartVideoVisit = async () => {
    if (!selectedId) return;
    try {
      const room = await api.createVideoRoom({
        client_id: selectedId,
        provider_name: contactForm.assigned_rn || "Rachel Vance, RN",
        session_type: videoVisitType,
      });
      setVideoSession(room);
      pushToast(`HIPAA Video Visit Room ${room.room_id} provisioned`, "success");
    } catch (err) {
      pushToast(`Video visit failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleAddDiagnosis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !newDx.trim()) return;
    const current: string[] = Array.isArray(detail?.diagnoses) ? detail.diagnoses : [];
    try {
      const updated = await api.updateEhrClient(selectedId, {
        diagnoses: [...current, newDx.trim()],
      });
      setDetail(updated);
      setNewDx("");
      pushToast("Added ICD-10 diagnosis to chart", "success");
    } catch (err) {
      pushToast(`Diagnosis update failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleAddClinicalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !noteBody.trim()) return;
    try {
      await api.addClinicalNote(selectedId, {
        note_type: noteType,
        author: noteAuthor.trim() || "Rachel Vance, RN",
        title: noteTitle.trim() || noteType,
        body: noteBody.trim(),
      });
      pushToast(`Saved ${noteType} to clinical chart`, "success");
      setNoteTitle("");
      setNoteBody("");
      void loadDetail(selectedId);
    } catch (err) {
      pushToast(`Clinical note failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleSaveVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    try {
      await api.recordVitals(selectedId, {
        systolic_bp: Number(sysBp) || 124,
        diastolic_bp: Number(diaBp) || 78,
        heart_rate_bpm: Number(hr) || 74,
        oxygen_saturation_pct: Number(spo2) || 98,
        temperature_fahrenheit: Number(temp) || 98.4,
        recorded_by: noteAuthor.trim() || "Rachel Vance, RN",
      });
      pushToast("Client vitals recorded in EHR", "success");
      void loadDetail(selectedId);
    } catch (err) {
      pushToast(`Vitals save failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleLogMedPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !medName.trim()) return;
    try {
      await api.recordMedPass(selectedId, {
        medication_name: medName.trim(),
        dose_schedule: medDose.trim() || "Morning 08:00",
        status: "TAKEN",
        administered_by: noteAuthor.trim() || "Rachel Vance, RN",
      });
      pushToast(`Logged eMAR med pass for ${medName.trim()}`, "success");
      setMedName("");
      void loadDetail(selectedId);
    } catch (err) {
      pushToast(`Med pass failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const client = detail ?? clients.find((c) => c.id === selectedId);
  const diagnoses: string[] = Array.isArray(client?.diagnoses) ? client.diagnoses : [];
  const medications: any[] = Array.isArray(client?.medications) ? client.medications : [];
  const vitals: Record<string, any> = typeof client?.vitals === "object" && client?.vitals ? client.vitals : {};
  const clinicalNotes: Array<Record<string, any>> = Array.isArray(client?.clinicalNotes)
    ? client.clinicalNotes
    : [];

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-[#00bbff]">
            Full-Feature Clinical Electronic Health Record
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
            Client EHR — Contact Info, Clinical Notes, Vitals & eMAR
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewClient((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#00bbff] px-3.5 py-2 text-xs font-semibold text-black hover:bg-[#33c9ff]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Add New Client
          </button>
          <button
            type="button"
            onClick={() => void loadClients()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#00bbff]" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Inline Add New Client Form */}
      {showNewClient && (
        <section className="rounded-2xl bg-zinc-800 p-4 ring-1 ring-[#00bbff]/40">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-100">
              Create New Client EHR Chart
            </h2>
            <button
              type="button"
              onClick={() => setShowNewClient(false)}
              className="text-zinc-400 hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <form onSubmit={handleCreateClient} className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-3">
            <input required value={newClient.name} onChange={(e) => setNewClient((s) => ({ ...s, name: e.target.value }))} placeholder="Full Client Name *" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
            <input value={newClient.dob} onChange={(e) => setNewClient((s) => ({ ...s, dob: e.target.value }))} placeholder="DOB (YYYY-MM-DD)" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
            <input value={newClient.medicaid_id} onChange={(e) => setNewClient((s) => ({ ...s, medicaid_id: e.target.value }))} placeholder="Wisconsin Medicaid ID" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
            <input value={newClient.phone} onChange={(e) => setNewClient((s) => ({ ...s, phone: e.target.value }))} placeholder="Phone Number" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
            <AddressAutocompleteInput
              value={newClient.address}
              onChange={(val) => setNewClient((s) => ({ ...s, address: val }))}
              placeholder="Home Address (Auto-fill)"
              className="w-full rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
            />
            <input value={newClient.emergency_contact} onChange={(e) => setNewClient((s) => ({ ...s, emergency_contact: e.target.value }))} placeholder="Emergency Contact (Name & Phone)" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
            <input value={newClient.physician} onChange={(e) => setNewClient((s) => ({ ...s, physician: e.target.value }))} placeholder="Primary Care Physician" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
            <input value={newClient.payer_name} onChange={(e) => setNewClient((s) => ({ ...s, payer_name: e.target.value }))} placeholder="Payer / MCO" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
            <input value={newClient.notes} onChange={(e) => setNewClient((s) => ({ ...s, notes: e.target.value }))} placeholder="Initial Clinical Note" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
            <button type="submit" className="rounded-xl bg-[#00bbff] py-2 font-semibold text-black hover:bg-[#33c9ff] sm:col-span-3">
              Create Client Chart
            </button>
          </form>
        </section>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-4">
        {/* Client Roster */}
        <aside className="space-y-1.5 rounded-2xl bg-zinc-800 p-3">
          <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Client Charts ({clients.length})
          </p>
          {clients.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedId(c.id)}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition ${
                selectedId === c.id
                  ? "bg-[#00364b] text-[#00bbff]"
                  : "bg-zinc-900 text-zinc-200 hover:bg-zinc-700/70"
              }`}
            >
              <div className="min-w-0">
                <p className="truncate font-semibold">{c.name}</p>
                <p className="truncate text-[11px] opacity-75">
                  {c.medicaid_id ?? "No Medicaid ID"}
                </p>
              </div>
              <span className="rounded-md bg-emerald-400/12 px-1.5 py-0.5 text-[10px] text-emerald-400">
                {c.status ?? "Active"}
              </span>
            </button>
          ))}
        </aside>

        {/* Client Chart Workspace */}
        <div className="space-y-4 lg:col-span-3">
          {client && (
            <>
              {/* Header + Editable Contact Info & Care Team */}
              <section className="rounded-2xl bg-zinc-800 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#00bbff]/15 text-[#00bbff]">
                      <User className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-zinc-100">{client.name}</h2>
                        <span className="rounded-md bg-zinc-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#00bbff]">
                          {client.mrn ?? "MRN Pending"}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400">
                        Chart ID <span className="font-mono">{client.id}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await api.initiateCall({
                          recipient_phone: contactForm.phone || "(414) 555-0192",
                          recipient_name: client.name,
                          client_id: client.id,
                          call_reason: "EHR Direct Clinical Call",
                        });
                        pushToast(`VoIP call logged with ${client.name} (${res.call_id})`, "success");
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-2.5 py-2 text-xs font-medium text-emerald-400 hover:bg-zinc-700"
                    >
                      <PhoneCall className="h-3.5 w-3.5" />
                      Call
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.sendEmail({
                          recipient: "careteam@agencyos.local",
                          recipient_name: client.name,
                          subject: `[HIPAA] Clinical Update — ${client.name}`,
                          body: `Care coordination email initiated directly from Client EHR (${client.mrn ?? client.id}).`,
                          client_id: client.id,
                          client_name: client.name,
                        });
                        pushToast(`HIPAA email sent for ${client.name}`, "success");
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-2.5 py-2 text-xs font-medium text-[#00bbff] hover:bg-zinc-700"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Email
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await api.sendFax({
                          recipient_name: contactForm.physician || "Primary Care Physician",
                          recipient_fax: "414-555-0148",
                          subject: `CMS-485 & F2F Orders — ${client.name}`,
                          body: `HIPAA fax initiated from Client EHR (${client.mrn ?? client.id}).`,
                          client_id: client.id,
                          client_name: client.name,
                        });
                        pushToast(`SRFax HIPAA fax (${res.status}) queued for ${client.name}`, "success");
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-2.5 py-2 text-xs font-medium text-amber-400 hover:bg-zinc-700"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Fax MD
                    </button>
                    <label
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-zinc-900 px-2.5 py-2 text-xs font-medium text-sky-300 hover:bg-zinc-700"
                      title={`Upload file to ${client.name}'s EHR chart`}
                    >
                      <Plus className="h-3.5 w-3.5" />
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
                            await api.uploadVaultFile({
                              client_id: client.id,
                              entity_type: "client",
                              title: file.name,
                              category: "Client EHR Attachment",
                              file_size_bytes: file.size || 32000,
                              file_data_base64: b64,
                            });
                            pushToast(`Added "${file.name}" to ${client.name}'s EHR file vault`, "success");
                          };
                          reader.readAsDataURL(file);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleGenerateMrn()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                    >
                      <Hash className="h-3.5 w-3.5 text-[#00bbff]" />
                      Generate MRN
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStartVideoVisit()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400/15 px-3 py-2 text-xs font-semibold text-emerald-400 hover:bg-emerald-400/25"
                    >
                      <Video className="h-3.5 w-3.5" />
                      Start Video Visit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void loadPAWalkthrough(client.id);
                        setActiveView("pa-copilot");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#00bbff] px-3.5 py-2 text-xs font-semibold text-black hover:bg-[#33c9ff]"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      Open Prior Auth Copilot
                    </button>
                  </div>
                </div>

                {/* Inline HIPAA Video Visit Session Card */}
                {videoSession && (
                  <div className="mb-3 rounded-xl bg-emerald-950/40 p-3.5 text-xs ring-1 ring-emerald-500/30">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-emerald-400">
                          HIPAA WebRTC Video Visit Active · {videoSession.room_id}
                        </p>
                        <p className="mt-0.5 text-zinc-300">{videoSession.session_type}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#00bbff] break-all">
                          {videoSession.session_url}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.addClinicalNote(client.id, {
                              note_type: "RN Supervisory",
                              author: contactForm.assigned_rn || "Rachel Vance, RN",
                              title: `HIPAA Video Visit (${videoSession.room_id})`,
                              body: `Completed HIPAA telehealth video visit (${videoSession.session_type}). Room: ${videoSession.session_url}`,
                            });
                            pushToast("Logged video visit to clinical notes", "success");
                            void loadDetail(client.id);
                          }}
                          className="rounded-lg bg-[#00bbff] px-3 py-1.5 font-semibold text-black hover:bg-[#33c9ff]"
                        >
                          Log Visit to Notes
                        </button>
                        <button
                          type="button"
                          onClick={() => setVideoSession(null)}
                          className="rounded-lg bg-zinc-800 px-2.5 py-1.5 text-zinc-300"
                        >
                          End
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[11px] text-zinc-400">Video Visit Type:</span>
                  <select
                    value={videoVisitType}
                    onChange={(e) => setVideoVisitType(e.target.value)}
                    className="rounded-lg bg-zinc-900 px-2.5 py-1 text-zinc-200 outline-none focus:ring-1 focus:ring-[#00bbff]"
                  >
                    <option value="60-Day RN Supervisory Visit (Wis. Admin. Code § DHS 105.17)">60-Day RN Supervisory Visit (DHS 105.17)</option>
                    <option value="Initial RN Assessment & PCST Telehealth">Initial RN Assessment & PCST Telehealth</option>
                    <option value="Change of Condition Evaluation">Change of Condition Evaluation</option>
                    <option value="Family / POA Care Plan Conference">Family / POA Care Plan Conference</option>
                  </select>
                </div>

                <form onSubmit={handleSaveContactInfo} className="space-y-2.5 text-xs">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    <Phone className="h-3.5 w-3.5 text-[#00bbff]" />
                    Contact Information & Care Team
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input value={contactForm.phone} onChange={(e) => setContactForm((s) => ({ ...s, phone: e.target.value }))} placeholder="Phone" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <AddressAutocompleteInput
                      value={contactForm.address}
                      onChange={(val) => setContactForm((s) => ({ ...s, address: val }))}
                      placeholder="Address (Auto-fill)"
                      className="w-full rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                    />
                    <input value={contactForm.emergency_contact} onChange={(e) => setContactForm((s) => ({ ...s, emergency_contact: e.target.value }))} placeholder="Emergency Contact" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={contactForm.physician} onChange={(e) => setContactForm((s) => ({ ...s, physician: e.target.value }))} placeholder="Physician" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={contactForm.medicaid_id} onChange={(e) => setContactForm((s) => ({ ...s, medicaid_id: e.target.value }))} placeholder="Medicaid ID" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={contactForm.payer_name} onChange={(e) => setContactForm((s) => ({ ...s, payer_name: e.target.value }))} placeholder="Payer / MCO" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={contactForm.assigned_rn} onChange={(e) => setContactForm((s) => ({ ...s, assigned_rn: e.target.value }))} placeholder="Assigned RN" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={contactForm.assigned_pcw} onChange={(e) => setContactForm((s) => ({ ...s, assigned_pcw: e.target.value }))} placeholder="Assigned PCW" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={contactForm.dob} onChange={(e) => setContactForm((s) => ({ ...s, dob: e.target.value }))} placeholder="DOB (YYYY-MM-DD)" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                  </div>

                  {/* Full Medical Data & Clinical Profile Fields */}
                  <div className="flex items-center gap-1.5 pt-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    <Stethoscope className="h-3.5 w-3.5 text-emerald-400" />
                    Comprehensive Medical Profile & Precautions
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input value={medicalProfile.primary_icd10} onChange={(e) => setMedicalProfile((m) => ({ ...m, primary_icd10: e.target.value }))} placeholder="Primary ICD-10 (e.g. G30.9)" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={medicalProfile.allergies} onChange={(e) => setMedicalProfile((m) => ({ ...m, allergies: e.target.value }))} placeholder="Allergies (e.g. NKDA / Penicillin)" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <select value={medicalProfile.code_status} onChange={(e) => setMedicalProfile((m) => ({ ...m, code_status: e.target.value }))} className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]">
                      <option value="Full Code">Code Status: Full Code</option>
                      <option value="DNR">Code Status: DNR</option>
                      <option value="DNI">Code Status: DNI</option>
                      <option value="Comfort Care">Code Status: Comfort Care</option>
                    </select>
                    <select value={medicalProfile.fall_risk} onChange={(e) => setMedicalProfile((m) => ({ ...m, fall_risk: e.target.value }))} className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]">
                      <option value="Low">Fall Risk: Low</option>
                      <option value="Moderate">Fall Risk: Moderate</option>
                      <option value="High">Fall Risk: High</option>
                    </select>
                    <input value={medicalProfile.mobility_device} onChange={(e) => setMedicalProfile((m) => ({ ...m, mobility_device: e.target.value }))} placeholder="Mobility / Assistive Device" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={medicalProfile.diet_precautions} onChange={(e) => setMedicalProfile((m) => ({ ...m, diet_precautions: e.target.value }))} placeholder="Diet / Swallowing Precautions" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={medicalProfile.primary_pharmacy} onChange={(e) => setMedicalProfile((m) => ({ ...m, primary_pharmacy: e.target.value }))} placeholder="Primary Pharmacy & Phone" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={medicalProfile.hospital_preference} onChange={(e) => setMedicalProfile((m) => ({ ...m, hospital_preference: e.target.value }))} placeholder="Preferred Hospital" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={medicalProfile.advance_directives} onChange={(e) => setMedicalProfile((m) => ({ ...m, advance_directives: e.target.value }))} placeholder="Advance Directives / POA" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={medicalProfile.clinical_history} onChange={(e) => setMedicalProfile((m) => ({ ...m, clinical_history: e.target.value }))} placeholder="Medical / Surgical History Summary" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff] sm:col-span-2" />
                    <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-2 font-semibold text-[#00bbff] hover:bg-zinc-700">
                      <Save className="h-3.5 w-3.5" />
                      Save Chart & Medical Data
                    </button>
                  </div>
                </form>
              </section>

              {/* Insightly-Style Timestamped Clinical & Progress Notes Section */}
              <section className="rounded-2xl bg-zinc-800 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-[#00bbff]" />
                    <h3 className="text-sm font-semibold text-zinc-100">
                      Clinical & Progress Notes ({clinicalNotes.length})
                    </h3>
                  </div>
                  <input
                    value={noteSearch}
                    onChange={(e) => setNoteSearch(e.target.value)}
                    placeholder="Search notes..."
                    className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                  />
                </div>
                <form onSubmit={handleAddClinicalNote} className="mb-4 space-y-2 text-xs">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select value={noteType} onChange={(e) => setNoteType(e.target.value)} className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]">
                      {NOTE_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                    <input value={noteAuthor} onChange={(e) => setNoteAuthor(e.target.value)} placeholder="Author (RN / PCW / Admin)" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} placeholder="Note Subject / Title" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                  </div>
                  <textarea
                    rows={3}
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                    placeholder="Document RN supervisory observations, ADL status changes, physician communications, or progress notes..."
                    className="w-full rounded-xl bg-zinc-900 p-3 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={dictation.toggle}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                          dictation.listening
                            ? "bg-rose-500/20 text-rose-400 ring-1 ring-rose-500/40"
                            : "bg-zinc-900 text-zinc-200 hover:bg-zinc-700"
                        }`}
                      >
                        {dictation.listening ? (
                          <>
                            <MicOff className="h-3.5 w-3.5 animate-pulse" />
                            Stop Dictation
                          </>
                        ) : (
                          <>
                            <Mic className="h-3.5 w-3.5 text-[#00bbff]" />
                            Voice-to-Text Note
                          </>
                        )}
                      </button>
                      {dictation.interim && (
                        <span className="text-[11px] italic text-zinc-400">
                          Hearing: &ldquo;{dictation.interim}&rdquo;
                        </span>
                      )}
                      {dictation.error && (
                        <span className="text-[11px] text-amber-400">
                          {dictation.error}
                        </span>
                      )}
                    </div>
                    <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-[#00bbff] px-4 py-2 font-semibold text-black hover:bg-[#33c9ff]">
                      <Plus className="h-3.5 w-3.5" />
                      Add Clinical Note
                    </button>
                  </div>
                </form>

                <div className="max-h-64 space-y-2 overflow-y-auto">
                  {clinicalNotes.filter((n) =>
                    !noteSearch.trim() ||
                    `${n.title ?? ""} ${n.body ?? ""} ${n.note_type ?? ""}`
                      .toLowerCase()
                      .includes(noteSearch.toLowerCase()),
                  ).length > 0 ? (
                    clinicalNotes
                      .filter(
                        (n) =>
                          !noteSearch.trim() ||
                          `${n.title ?? ""} ${n.body ?? ""} ${n.note_type ?? ""}`
                            .toLowerCase()
                            .includes(noteSearch.toLowerCase()),
                      )
                      .map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-xl bg-zinc-900 p-3 text-xs ${
                            n.pinned ? "ring-1 ring-[#0ea5e9]/40" : ""
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {Boolean(n.pinned) && (
                                <Pin className="h-3 w-3 text-[#0ea5e9]" />
                              )}
                              <span className="rounded-md bg-[#00bbff]/15 px-2 py-0.5 text-[10px] font-semibold text-[#00bbff]">
                                {n.note_type}
                              </span>
                              <span className="font-semibold text-zinc-100">{n.title}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] text-zinc-500">
                                {n.author} · {String(n.created_at).slice(0, 16)}
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.toggleClinicalNotePin(client.id, n.id);
                                  void loadDetail(client.id);
                                }}
                                title={n.pinned ? "Unpin note" : "Pin note to top"}
                                className="rounded p-1 text-zinc-500 hover:text-[#0ea5e9]"
                              >
                                <Pin className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.deleteClinicalNote(client.id, n.id);
                                  void loadDetail(client.id);
                                }}
                                title="Delete note"
                                className="rounded p-1 text-zinc-500 hover:text-rose-400"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                          <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-zinc-300">
                            {n.body}
                          </p>
                        </div>
                      ))
                  ) : (
                    <p className="text-xs text-zinc-500">
                      {client.notes || "No clinical notes recorded yet. Add or dictate the first note above."}
                    </p>
                  )}
                </div>
              </section>

              {/* Vitals + Diagnoses/eMAR */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <section className="rounded-2xl bg-zinc-800 p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <HeartPulse className="h-4 w-4 text-emerald-400" />
                    <h3 className="text-sm font-semibold text-zinc-100">
                      Vitals Flowsheet
                    </h3>
                  </div>
                  <div className="mb-3 grid grid-cols-2 gap-2 rounded-xl bg-zinc-900 p-3 text-xs">
                    <div>
                      <span className="text-zinc-500">Blood Pressure</span>
                      <p className="font-mono text-sm font-semibold text-zinc-100">
                        {vitals.bp ?? `${sysBp}/${diaBp} mmHg`}
                      </p>
                    </div>
                    <div>
                      <span className="text-zinc-500">Heart Rate</span>
                      <p className="font-mono text-sm font-semibold text-zinc-100">
                        {vitals.hr ?? `${hr} bpm`}
                      </p>
                    </div>
                    <div>
                      <span className="text-zinc-500">SpO2</span>
                      <p className="font-mono text-sm font-semibold text-zinc-100">
                        {vitals.spo2 ?? `${spo2}%`}
                      </p>
                    </div>
                    <div>
                      <span className="text-zinc-500">Temperature</span>
                      <p className="font-mono text-sm font-semibold text-zinc-100">
                        {vitals.temp ?? `${temp} °F`}
                      </p>
                    </div>
                  </div>
                  <form onSubmit={handleSaveVitals} className="grid grid-cols-3 gap-2 text-xs">
                    <input value={sysBp} onChange={(e) => setSysBp(e.target.value)} placeholder="Sys BP" className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={diaBp} onChange={(e) => setDiaBp(e.target.value)} placeholder="Dia BP" className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={hr} onChange={(e) => setHr(e.target.value)} placeholder="HR" className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={spo2} onChange={(e) => setSpo2(e.target.value)} placeholder="SpO2 %" className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={temp} onChange={(e) => setTemp(e.target.value)} placeholder="Temp °F" className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <button type="submit" className="rounded-lg bg-zinc-900 font-semibold text-[#00bbff] hover:bg-zinc-700">
                      Save Vitals
                    </button>
                  </form>
                </section>

                <section className="rounded-2xl bg-zinc-800 p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <Pill className="h-4 w-4 text-[#00bbff]" />
                    <h3 className="text-sm font-semibold text-zinc-100">
                      ICD-10 Diagnoses & eMAR
                    </h3>
                  </div>
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {diagnoses.map((d, i) => (
                      <span key={i} className="rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-200">
                        {typeof d === "string" ? d : JSON.stringify(d)}
                      </span>
                    ))}
                  </div>
                  <form onSubmit={handleAddDiagnosis} className="mb-3 flex gap-2 text-xs">
                    <input
                      value={newDx}
                      onChange={(e) => setNewDx(e.target.value)}
                      placeholder="Search or enter ICD-10 (e.g. I10 Essential Hypertension)"
                      className="flex-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (newDx.trim().length < 2) {
                          pushToast("Type at least 2 characters to search ICD-10", "info");
                          return;
                        }
                        try {
                          const res = await api.searchIcd10(newDx.trim(), 5);
                          const hit = (res.results ?? res.codes ?? [])[0];
                          if (hit) {
                            setNewDx(`${hit.code} ${hit.description || hit.name || ""}`.trim());
                            pushToast(`Matched ICD-10: ${hit.code} ${hit.description || ""}`, "success");
                          } else {
                            pushToast(`No ICD-10 match for "${newDx.trim()}"`, "info");
                          }
                        } catch (err) {
                          pushToast(`ICD-10 lookup error: ${String(err)}`, "error");
                        }
                      }}
                      className="rounded-lg bg-zinc-900 px-2.5 py-1.5 font-medium text-emerald-400 hover:bg-zinc-700"
                    >
                      Lookup ICD-10
                    </button>
                    <button type="submit" className="rounded-lg bg-zinc-900 px-2.5 py-1.5 font-semibold text-[#00bbff] hover:bg-zinc-700">
                      Add Dx
                    </button>
                  </form>
                  <div className="mb-2 max-h-24 space-y-1 overflow-y-auto">
                    {medications.map((m, i) => (
                      <div key={i} className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300">
                        {typeof m === "string" ? m : `${m.name ?? m.medication ?? "Med"} · ${m.dosage ?? ""}`}
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleLogMedPass} className="flex gap-2 text-xs">
                    <input value={medName} onChange={(e) => setMedName(e.target.value)} placeholder="Medication" className="flex-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <input value={medDose} onChange={(e) => setMedDose(e.target.value)} placeholder="Schedule" className="w-28 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]" />
                    <button type="submit" className="rounded-lg bg-[#00bbff] px-3 py-1.5 font-semibold text-black hover:bg-[#33c9ff]">
                      Log MAR
                    </button>
                  </form>
                </section>
              </div>

              {/* Integrated Omnichannel Communications Feed for this Client */}
              <section className="rounded-2xl bg-zinc-800 p-4 text-xs">
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-[#0ea5e9]" />
                    <h3 className="text-sm font-semibold text-zinc-100">
                      Integrated Client Communications (VoIP · HIPAA Mail · SRFax · SMS)
                    </h3>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => setActiveView("voip")} className="rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] text-emerald-400 hover:bg-zinc-700">Open VoIP</button>
                    <button type="button" onClick={() => setActiveView("email")} className="rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] text-[#38bdf8] hover:bg-zinc-700">Open Mail</button>
                    <button type="button" onClick={() => setActiveView("fax")} className="rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] text-amber-400 hover:bg-zinc-700">Open SRFax</button>
                  </div>
                </div>
                {clientComms.length === 0 ? (
                  <p className="text-zinc-500">
                    No calls, emails, or faxes logged for {client.name} yet. Use Call, Email, or Fax MD above.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {clientComms.map((cm) => (
                      <div key={cm.id} className="rounded-xl bg-zinc-900 p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded bg-[#0ea5e9]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#38bdf8]">
                            {cm.channel}
                          </span>
                          <span className="font-mono text-[10px] text-zinc-500">
                            {String(cm.created_at ?? "").slice(0, 16)}
                          </span>
                        </div>
                        <p className="mt-1 truncate font-semibold text-zinc-100">{cm.subject}</p>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-400">{cm.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Reusable T1019 Units <-> Hours Medicaid Conversion Widget */
export function UnitsHoursConverterWidget() {
  const [units, setUnits] = useState<string>("80");
  const [hours, setHours] = useState<string>("20");
  const [ratePerUnit, setRatePerUnit] = useState<string>("5.84");

  const handleUnitsChange = (val: string) => {
    setUnits(val);
    const n = Number(val);
    if (Number.isFinite(n) && n >= 0) {
      setHours((n / 4).toFixed(2).replace(/\.00$/, ""));
    }
  };

  const handleHoursChange = (val: string) => {
    setHours(val);
    const n = Number(val);
    if (Number.isFinite(n) && n >= 0) {
      setUnits(String(Math.round(n * 4)));
    }
  };

  const numUnits = Math.max(0, Number(units) || 0);
  const numHours = Math.max(0, Number(hours) || 0);
  const unitRate = Math.max(0, Number(ratePerUnit) || 5.84);
  const weeklyRev = numUnits * unitRate;
  const yearlyRev = weeklyRev * 52;

  return (
    <section className="rounded-2xl bg-zinc-800 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Calculator className="h-4 w-4 text-[#00bbff]" />
          <h2 className="text-sm font-semibold text-zinc-100">
            T1019 Units ↔ Hours Medicaid Converter
          </h2>
        </div>
        <span className="rounded-md bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
          1 hr = 4 × 15-min units
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-xl bg-zinc-900 p-3">
          <label className="block text-[11px] font-medium text-zinc-400">
            T1019 Units / Week
          </label>
          <input
            type="number"
            min={0}
            value={units}
            onChange={(e) => handleUnitsChange(e.target.value)}
            className="mt-1 w-full bg-transparent font-mono text-xl font-bold text-[#00bbff] outline-none"
          />
        </div>
        <div className="rounded-xl bg-zinc-900 p-3">
          <label className="block text-[11px] font-medium text-zinc-400">
            Authorized Hours / Week
          </label>
          <input
            type="number"
            min={0}
            step={0.25}
            value={hours}
            onChange={(e) => handleHoursChange(e.target.value)}
            className="mt-1 w-full bg-transparent font-mono text-xl font-bold text-zinc-100 outline-none"
          />
        </div>
        <div className="rounded-xl bg-zinc-900 p-3">
          <label className="block text-[11px] font-medium text-zinc-400">
            Unit Rate ($/15-min)
          </label>
          <input
            type="number"
            min={0}
            step={0.01}
            value={ratePerUnit}
            onChange={(e) => setRatePerUnit(e.target.value)}
            className="mt-1 w-full bg-transparent font-mono text-xl font-bold text-emerald-400 outline-none"
          />
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-zinc-900/70 p-2.5 text-center text-xs">
        <div>
          <p className="text-[10px] uppercase text-zinc-500">Per Day (7d)</p>
          <p className="font-mono font-semibold text-zinc-200">
            {(numHours / 7).toFixed(2)} hrs
          </p>
        </div>
        <div>
          <p className="text-[10px] uppercase text-zinc-500">Weekly Billing</p>
          <p className="font-mono font-semibold text-emerald-400">
            ${weeklyRev.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
        <div>
          <p className="text-[10px] uppercase text-zinc-500">52-Wk PA Value</p>
          <p className="font-mono font-semibold text-[#00bbff]">
            ${yearlyRev.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </p>
        </div>
      </div>
    </section>
  );
}
