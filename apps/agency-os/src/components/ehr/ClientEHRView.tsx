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
import { buildClientTimeline, daysTo, fmtD, refForClient } from "@/lib/clientTimeline";
import { AGENCY_NAME } from "@/config/agency";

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
  const [referrals, setReferrals] = useState<Array<Record<string, any>>>([]);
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

  const [loadError, setLoadError] = useState<string | null>(null);
  const loadClients = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.getEhrClients();
      const list = res.clients ?? [];
      setClients(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
      pushToast(`Client roster failed to load: ${err instanceof Error ? err.message : String(err)}`, "error");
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
    api
      .listReferrals()
      .then((d) => setReferrals(d.referrals ?? []))
      .catch((err) =>
        pushToast(
          `Referral timeline data failed to load: ${err instanceof Error ? err.message : String(err)}`,
          "error",
        ),
      );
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
    <div className="mx-auto max-w-[1600px] space-y-4 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#3e4850] pb-4">
        <div>
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">
            <Stethoscope className="h-3.5 w-3.5 text-[#7bd0ff]" />
            Clinical EHR · {AGENCY_NAME} · WI-PCA-44910
          </div>
          <h1 className="mt-1 font-serif text-lg font-semibold tracking-tight text-[#e1e2e8]">
            Client EHR Chart
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-1.5 border border-[#4fdbc8] bg-[#4fdbc8]/10 px-2.5 py-1 font-mono text-[11px] text-[#4fdbc8] tabular-nums md:flex">
            Nurse Rachel · HIPAA
          </div>
          <button
            type="button"
            onClick={() => setShowNewClient((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-3 py-1.5 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Add New Client
          </button>
          <button
            type="button"
            onClick={() => void loadClients()}
            className="inline-flex items-center gap-1.5 rounded-none border border-[#3e4850] bg-[#191c20] px-3 py-1.5 text-xs font-medium text-[#bec8d2] hover:border-[#7bd0ff] hover:text-[#e1e2e8]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#7bd0ff]" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI strip */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-start justify-between border border-[#3e4850] border-l-2 border-l-[#7bd0ff] bg-[#1d2024] p-3.5">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Client Charts</div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-[#e1e2e8] tabular-nums">{clients.length}</div>
            <div className="mt-1 text-[11px] text-[#bec8d2]">Medicaid LTC roster</div>
          </div>
          <User className="h-5 w-5 text-[#7bd0ff]" />
        </div>
        <div className="flex items-start justify-between border border-[#3e4850] border-l-2 border-l-[#7bd0ff] bg-[#1d2024] p-3.5">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Selected Chart</div>
            <div className="mt-1.5 truncate font-mono text-sm font-semibold text-[#7bd0ff] tabular-nums">{client?.mrn ?? "MRN Pending"}</div>
            <div className="mt-1 text-[11px] text-[#bec8d2]">{client?.name ?? "No client selected"}</div>
          </div>
          <Hash className="h-5 w-5 text-[#7bd0ff]" />
        </div>
        <div className="flex items-start justify-between border border-[#3e4850] border-l-2 border-l-[#ffb4ab] bg-[#1d2024] p-3.5">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Clinical Notes</div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-[#ffb4ab] tabular-nums">{clinicalNotes.length}</div>
            <div className="mt-1 text-[11px] text-[#ffb4ab]/90">Signed &amp; timestamped</div>
          </div>
          <FileText className="h-5 w-5 text-[#ffb4ab]" />
        </div>
        <div className="flex items-start justify-between border border-[#3e4850] border-l-2 border-l-[#4fdbc8] bg-[#1d2024] p-3.5">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Active ICD-10</div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-[#4fdbc8] tabular-nums">{diagnoses.length}</div>
            <div className="mt-1 text-[11px] text-[#bec8d2]">Problem list entries</div>
          </div>
          <HeartPulse className="h-5 w-5 text-[#4fdbc8]" />
        </div>
      </section>

      {/* Inline Add New Client Form */}
      {showNewClient && (
        <section className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4">
          <div className="mb-3 flex items-center justify-between border-b border-[#3e4850] pb-2">
            <h2 className="font-serif font-serif text-xs font-semibold uppercase tracking-tight text-[#e1e2e8]">
              Create New Client EHR Chart
            </h2>
            <button
              type="button"
              onClick={() => setShowNewClient(false)}
              className="text-[#88929b] hover:text-[#e1e2e8]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <form onSubmit={handleCreateClient} className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-3">
            <input required value={newClient.name} onChange={(e) => setNewClient((s) => ({ ...s, name: e.target.value }))} placeholder="Full Client Name *" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
            <input value={newClient.dob} onChange={(e) => setNewClient((s) => ({ ...s, dob: e.target.value }))} placeholder="DOB (YYYY-MM-DD)" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
            <input value={newClient.medicaid_id} onChange={(e) => setNewClient((s) => ({ ...s, medicaid_id: e.target.value }))} placeholder="Wisconsin Medicaid ID" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
            <input value={newClient.phone} onChange={(e) => setNewClient((s) => ({ ...s, phone: e.target.value }))} placeholder="Phone Number" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
            <AddressAutocompleteInput
              value={newClient.address}
              onChange={(val) => setNewClient((s) => ({ ...s, address: val }))}
              placeholder="Home Address (Auto-fill)"
              className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]"
            />
            <input value={newClient.emergency_contact} onChange={(e) => setNewClient((s) => ({ ...s, emergency_contact: e.target.value }))} placeholder="Emergency Contact (Name & Phone)" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
            <input value={newClient.physician} onChange={(e) => setNewClient((s) => ({ ...s, physician: e.target.value }))} placeholder="Primary Care Physician" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
            <input value={newClient.payer_name} onChange={(e) => setNewClient((s) => ({ ...s, payer_name: e.target.value }))} placeholder="Payer / MCO" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
            <input value={newClient.notes} onChange={(e) => setNewClient((s) => ({ ...s, notes: e.target.value }))} placeholder="Initial Clinical Note" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
            <button type="submit" className="rounded-none border border-[#7bd0ff] bg-[#7bd0ff] py-2 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff] sm:col-span-3">
              Create Client Chart
            </button>
          </form>
        </section>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        {/* Client Roster */}
        <aside className="rounded-none border border-[#3e4850] bg-[#1d2024] lg:self-start">
          <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">
              Client Charts
            </span>
            <span className="border border-[#3e4850] bg-[#272a2f] px-1.5 py-0.5 font-mono text-[10px] text-[#bec8d2] tabular-nums">
              {clients.length}
            </span>
          </div>
          <div className="max-h-[640px] divide-y divide-[#3e4850] overflow-y-auto">
            {clients.length === 0 && (
              <div className="flex flex-col items-center gap-1.5 px-4 py-10 text-center">
                <User className="h-5 w-5 text-[#88929b]" />
                <p className="text-xs text-[#bec8d2]">{loadError ? "Client roster unavailable" : "No client charts yet"}</p>
                <p className="text-[11px] text-[#88929b]">
                  {loadError ? loadError : "Use “Add New Client” above to create the first chart."}
                </p>
                {loadError && (
                  <button type="button" onClick={() => void loadClients()} className="mt-1 border border-[#3e4850] px-2.5 py-1 text-[11px] text-[#7bd0ff] hover:bg-[#272a2f]">
                    Retry
                  </button>
                )}
              </div>
            )}
            {clients.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                className={`flex w-full items-center justify-between gap-2 border-l-2 px-3 py-2.5 text-left text-xs transition-colors ${
                  selectedId === c.id
                    ? "border-l-[#7bd0ff] bg-[#272a2f] text-[#e1e2e8]"
                    : "border-l-transparent text-[#bec8d2] hover:bg-[#272a2f]/60 hover:text-[#e1e2e8]"
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="truncate font-mono text-[10px] text-[#88929b] tabular-nums">
                    {c.medicaid_id ?? "No Medicaid ID"}
                  </p>
                </div>
                <span className="shrink-0 border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#4fdbc8]">
                  {c.status ?? "Active"}
                </span>
              </button>
            ))}
          </div>
        </aside>

        {/* Client Chart Workspace */}
        <div className="space-y-4 lg:col-span-3">
          {!client && (
            <div className="flex h-64 flex-col items-center justify-center gap-1.5 border border-dashed border-[#3e4850] text-center">
              <Stethoscope className="h-5 w-5 text-[#88929b]" />
              <p className="text-xs text-[#bec8d2]">No client selected</p>
              <p className="text-[11px] text-[#88929b]">Select a chart from the roster or add a new client.</p>
            </div>
          )}
          {client && (
            <>
              {/* Header + Editable Contact Info & Care Team */}
              <section className="rounded-none border border-[#3e4850] border-l-2 border-l-[#7bd0ff] bg-[#1d2024]">
                <div className="flex flex-col gap-3 border-b border-[#3e4850] p-4 xl:flex-row xl:items-center xl:justify-between">
                  <div className="flex min-w-0 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <h2 className="font-serif text-lg font-semibold tracking-tight text-[#e1e2e8]">{client.name}</h2>
                      <span className="text-[#3e4850]">|</span>
                      <span className="border border-[#7bd0ff]/50 bg-[#7bd0ff]/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#7bd0ff] tabular-nums">
                        {client.mrn ?? "MRN Pending"}
                      </span>
                      <span className="text-[#3e4850]">|</span>
                      <span className="font-mono text-[11px] text-[#88929b] tabular-nums">
                        Chart {client.id}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 px-2 py-0.5 font-mono text-[11px] text-[#4fdbc8] tabular-nums">
                        {contactForm.status || "Active"}
                      </span>
                      <span className="border border-[#3e4850] bg-[#272a2f] px-2 py-0.5 font-mono text-[11px] text-[#bec8d2] tabular-nums">
                        DOB: {contactForm.dob || "—"}
                      </span>
                      <span className="border border-[#3e4850] bg-[#272a2f] px-2 py-0.5 font-mono text-[11px] text-[#bec8d2] tabular-nums">
                        RN: {contactForm.assigned_rn || "Unassigned"}
                      </span>
                      <span className="border border-[#3e4850] bg-[#272a2f] px-2 py-0.5 font-mono text-[11px] text-[#bec8d2] tabular-nums">
                        PCW: {contactForm.assigned_pcw || "Unassigned"}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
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
                      className="inline-flex items-center gap-1 rounded-none border border-[#3e4850] bg-[#272a2f] px-2.5 py-1.5 text-xs font-medium text-[#4fdbc8] hover:border-[#7bd0ff] hover:bg-[#272a2f]"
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
                      className="inline-flex items-center gap-1 rounded-none border border-[#3e4850] bg-[#272a2f] px-2.5 py-1.5 text-xs font-medium text-[#7bd0ff] hover:border-[#7bd0ff] hover:bg-[#272a2f]"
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
                      className="inline-flex items-center gap-1 rounded-none border border-[#3e4850] bg-[#272a2f] px-2.5 py-1.5 text-xs font-medium text-[#d9b877] hover:border-[#7bd0ff] hover:bg-[#272a2f]"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Fax MD
                    </button>
                    <label
                      className="inline-flex cursor-pointer items-center gap-1 rounded-none border border-[#3e4850] bg-[#272a2f] px-2.5 py-1.5 text-xs font-medium text-[#7bd0ff] hover:border-[#7bd0ff] hover:bg-[#272a2f]"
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
                      className="inline-flex items-center gap-1.5 rounded-none border border-[#3e4850] bg-[#272a2f] px-3 py-1.5 text-xs font-medium text-[#bec8d2] hover:border-[#7bd0ff] hover:bg-[#272a2f]"
                    >
                      <Hash className="h-3.5 w-3.5 text-[#7bd0ff]" />
                      Generate MRN
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStartVideoVisit()}
                      className="inline-flex items-center gap-1.5 rounded-none border border-[#4fdbc8] bg-[#4fdbc8]/10 px-3 py-1.5 text-xs font-semibold text-[#4fdbc8] hover:bg-[#4fdbc8]/20"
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
                      className="inline-flex items-center gap-1.5 rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-3 py-1.5 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      Open Prior Auth Copilot
                    </button>
                  </div>
                </div>

                {/* Inline HIPAA Video Visit Session Card */}
                {videoSession && (
                  <div className="m-4 mb-0 rounded-none border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#4fdbc8]">
                          HIPAA WebRTC Video Visit Active · {videoSession.room_id}
                        </p>
                        <p className="mt-0.5 text-[#bec8d2]">{videoSession.session_type}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#7bd0ff] break-all">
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
                          className="rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-3 py-1.5 font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                        >
                          Log Visit to Notes
                        </button>
                        <button
                          type="button"
                          onClick={() => setVideoSession(null)}
                          className="rounded-none border border-[#3e4850] bg-[#272a2f] px-2.5 py-1.5 text-[#bec8d2]"
                        >
                          End
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 border-t border-[#3e4850] px-4 py-2.5 text-xs">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Video Visit Type</span>
                  <select
                    value={videoVisitType}
                    onChange={(e) => setVideoVisitType(e.target.value)}
                    className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1 text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                  >
                    <option value="60-Day RN Supervisory Visit (Wis. Admin. Code § DHS 105.17)">60-Day RN Supervisory Visit (DHS 105.17)</option>
                    <option value="Initial RN Assessment & PCST Telehealth">Initial RN Assessment & PCST Telehealth</option>
                    <option value="Change of Condition Evaluation">Change of Condition Evaluation</option>
                    <option value="Family / POA Care Plan Conference">Family / POA Care Plan Conference</option>
                  </select>
                </div>

                <form onSubmit={handleSaveContactInfo} className="space-y-2.5 p-4 text-xs">
                  <div className="mb-1 flex items-center justify-between border-b border-[#3e4850] pb-2">
                    <div className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 text-[#7bd0ff]" />
                      <h3 className="font-serif text-xs font-semibold uppercase tracking-tight text-[#e1e2e8]">Contact Information &amp; Care Team</h3>
                    </div>
                    <span className="font-mono text-[10px] text-[#88929b] tabular-nums">DHS 105.17 CHART</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input value={contactForm.phone} onChange={(e) => setContactForm((s) => ({ ...s, phone: e.target.value }))} placeholder="Phone" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <AddressAutocompleteInput
                      value={contactForm.address}
                      onChange={(val) => setContactForm((s) => ({ ...s, address: val }))}
                      placeholder="Address (Auto-fill)"
                      className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]"
                    />
                    <input value={contactForm.emergency_contact} onChange={(e) => setContactForm((s) => ({ ...s, emergency_contact: e.target.value }))} placeholder="Emergency Contact" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={contactForm.physician} onChange={(e) => setContactForm((s) => ({ ...s, physician: e.target.value }))} placeholder="Physician" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={contactForm.medicaid_id} onChange={(e) => setContactForm((s) => ({ ...s, medicaid_id: e.target.value }))} placeholder="Medicaid ID" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={contactForm.payer_name} onChange={(e) => setContactForm((s) => ({ ...s, payer_name: e.target.value }))} placeholder="Payer / MCO" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={contactForm.assigned_rn} onChange={(e) => setContactForm((s) => ({ ...s, assigned_rn: e.target.value }))} placeholder="Assigned RN" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={contactForm.assigned_pcw} onChange={(e) => setContactForm((s) => ({ ...s, assigned_pcw: e.target.value }))} placeholder="Assigned PCW" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={contactForm.dob} onChange={(e) => setContactForm((s) => ({ ...s, dob: e.target.value }))} placeholder="DOB (YYYY-MM-DD)" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                  </div>

                  {/* Full Medical Data & Clinical Profile Fields */}
                  <div className="flex items-center gap-1.5 pt-2 text-[11px] font-semibold uppercase tracking-wider text-[#88929b]">
                    <Stethoscope className="h-3.5 w-3.5 text-[#4fdbc8]" />
                    Comprehensive Medical Profile & Precautions
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input value={medicalProfile.primary_icd10} onChange={(e) => setMedicalProfile((m) => ({ ...m, primary_icd10: e.target.value }))} placeholder="Primary ICD-10 (e.g. G30.9)" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={medicalProfile.allergies} onChange={(e) => setMedicalProfile((m) => ({ ...m, allergies: e.target.value }))} placeholder="Allergies (e.g. NKDA / Penicillin)" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <select value={medicalProfile.code_status} onChange={(e) => setMedicalProfile((m) => ({ ...m, code_status: e.target.value }))} className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]">
                      <option value="Full Code">Code Status: Full Code</option>
                      <option value="DNR">Code Status: DNR</option>
                      <option value="DNI">Code Status: DNI</option>
                      <option value="Comfort Care">Code Status: Comfort Care</option>
                    </select>
                    <select value={medicalProfile.fall_risk} onChange={(e) => setMedicalProfile((m) => ({ ...m, fall_risk: e.target.value }))} className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]">
                      <option value="Low">Fall Risk: Low</option>
                      <option value="Moderate">Fall Risk: Moderate</option>
                      <option value="High">Fall Risk: High</option>
                    </select>
                    <input value={medicalProfile.mobility_device} onChange={(e) => setMedicalProfile((m) => ({ ...m, mobility_device: e.target.value }))} placeholder="Mobility / Assistive Device" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={medicalProfile.diet_precautions} onChange={(e) => setMedicalProfile((m) => ({ ...m, diet_precautions: e.target.value }))} placeholder="Diet / Swallowing Precautions" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={medicalProfile.primary_pharmacy} onChange={(e) => setMedicalProfile((m) => ({ ...m, primary_pharmacy: e.target.value }))} placeholder="Primary Pharmacy & Phone" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={medicalProfile.hospital_preference} onChange={(e) => setMedicalProfile((m) => ({ ...m, hospital_preference: e.target.value }))} placeholder="Preferred Hospital" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={medicalProfile.advance_directives} onChange={(e) => setMedicalProfile((m) => ({ ...m, advance_directives: e.target.value }))} placeholder="Advance Directives / POA" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={medicalProfile.clinical_history} onChange={(e) => setMedicalProfile((m) => ({ ...m, clinical_history: e.target.value }))} placeholder="Medical / Surgical History Summary" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff] sm:col-span-2" />
                    <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 font-semibold text-[#7bd0ff] hover:border-[#7bd0ff] hover:bg-[#272a2f]">
                      <Save className="h-3.5 w-3.5" />
                      Save Chart & Medical Data
                    </button>
                  </div>
                </form>
              </section>

              {/* Care Timeline — intake/IA/485/PA/60-day milestones (single-source dates) */}
              {(() => { const t = buildClientTimeline(client, refForClient(referrals, client));
                const nd = daysTo(t.nextCycle.date), pd = daysTo(t.paExpiry);
                const tone = (d: number | null) => d === null ? "text-[#bec8d2]" : d < 0 ? "text-[#ffb4ab]" : d <= 14 ? "text-amber-300" : "text-[#4fdbc8]";
                return (
              <section className="rounded-none border border-[#3e4850] border-l-2 border-l-[#4fdbc8] bg-[#1d2024] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif text-xs font-semibold uppercase tracking-tight text-[#e1e2e8]">Care Timeline · 60-Day, IA &amp; PA</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {([["calendar","RN Calendar"],["sixty-day","60-Day Recerts"],["prior-auth","Prior Auth"],["submitted-pas","Submitted PAs"],["pcst","PCST"]] as const).map(([v,l]) => (
                      <button key={v} type="button" onClick={() => setActiveView(v as any)} className="border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1 text-[11px] text-[#7bd0ff] hover:border-[#7bd0ff]">{l} →</button>))}
                  </div>
                </div>
                <div className="mb-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="border border-[#3e4850] bg-[#191c20] p-3"><div className="text-[#88929b]">Next 60-day recert</div>
                    <div className={`mt-1 font-semibold ${tone(nd)}`}>{fmtD(t.nextCycle.date)}{nd !== null ? ` · ${nd < 0 ? `${-nd}d overdue` : `${nd}d left`}` : ""}</div></div>
                  <div className="border border-[#3e4850] bg-[#191c20] p-3"><div className="text-[#88929b]">PA expires</div>
                    <div className={`mt-1 font-semibold ${tone(pd)}`}>{fmtD(t.paExpiry)}{pd !== null ? ` · ${pd < 0 ? `${-pd}d ago` : `${pd}d left`}` : ""}</div></div>
                </div>
                <ol className="relative space-y-3 border-l border-[#3e4850] pl-5">
                  {t.miles.map((m, i) => { const past = m.date && m.date.getTime() < Date.now(); return (
                    <li key={i} className="relative text-xs">
                      <span className={`absolute -left-[25px] top-0.5 h-2.5 w-2.5 rounded-full border ${m.kind === "expiry" ? "border-[#ffb4ab] bg-[#ffb4ab]/40" : m.kind === "cycle" ? "border-amber-300 bg-amber-300/30" : past ? "border-[#4fdbc8] bg-[#4fdbc8]/40" : "border-[#7bd0ff] bg-[#7bd0ff]/20"}`} />
                      <span className="font-medium text-[#e1e2e8]">{m.label}</span>
                      <span className="ml-2 font-mono text-[#bec8d2] tabular-nums">{fmtD(m.date)}</span>
                      {m.seeded && <span className="ml-2 bg-amber-500/15 px-1.5 py-0.5 text-[10px] uppercase text-amber-300">seeded</span>}
                      {m.detail && <div className="text-[11px] text-[#88929b]">{m.detail}</div>}
                    </li>); })}
                </ol>
                <p className="mt-3 text-[11px] text-[#88929b]">Same dates as the 60-Day module and calendar layer (shared timeline model). Seeded = derived from the recorded F2F date until the chart records the actual milestone date.</p>
              </section>); })()}

              {/* Insightly-Style Timestamped Clinical & Progress Notes Section */}
              <section className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-[#7bd0ff]" />
                    <h3 className="font-serif text-xs font-semibold uppercase tracking-tight text-[#e1e2e8]">
                      Clinical & Progress Notes ({clinicalNotes.length})
                    </h3>
                  </div>
                  <input
                    value={noteSearch}
                    onChange={(e) => setNoteSearch(e.target.value)}
                    placeholder="Search notes..."
                    className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                  />
                </div>
                <form onSubmit={handleAddClinicalNote} className="mb-4 space-y-2 text-xs">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select value={noteType} onChange={(e) => setNoteType(e.target.value)} className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]">
                      {NOTE_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                    <input value={noteAuthor} onChange={(e) => setNoteAuthor(e.target.value)} placeholder="Author (RN / PCW / Admin)" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} placeholder="Note Subject / Title" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                  </div>
                  <textarea
                    rows={3}
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                    placeholder="Document RN supervisory observations, ADL status changes, physician communications, or progress notes..."
                    className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] p-3 text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={dictation.toggle}
                        className={`inline-flex items-center gap-1.5 rounded-none border px-3 py-1.5 text-xs font-semibold transition ${
                          dictation.listening
                            ? "border-[#ffb4ab]/60 bg-[#ffb4ab]/10 text-[#ffb4ab]"
                            : "bg-[#0b0e12] text-[#e1e2e8] hover:border-[#7bd0ff] hover:bg-[#272a2f]"
                        }`}
                      >
                        {dictation.listening ? (
                          <>
                            <MicOff className="h-3.5 w-3.5 animate-pulse" />
                            Stop Dictation
                          </>
                        ) : (
                          <>
                            <Mic className="h-3.5 w-3.5 text-[#7bd0ff]" />
                            Voice-to-Text Note
                          </>
                        )}
                      </button>
                      {dictation.interim && (
                        <span className="text-[11px] italic text-[#88929b]">
                          Hearing: &ldquo;{dictation.interim}&rdquo;
                        </span>
                      )}
                      {dictation.error && (
                        <span className="text-[11px] text-[#d9b877]">
                          {dictation.error}
                        </span>
                      )}
                    </div>
                    <button type="submit" className="inline-flex items-center gap-1.5 rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-4 py-2 font-semibold text-[#00354a] hover:bg-[#a7e0ff]">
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
                          className={`rounded-none border border-[#3e4850] bg-[#0b0e12] p-3 text-xs ${
                            n.pinned ? "border border-[#7bd0ff]/40" : ""
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {Boolean(n.pinned) && (
                                <Pin className="h-3 w-3 text-[#7bd0ff]" />
                              )}
                              <span className="rounded-md bg-[#7bd0ff]/10 px-2 py-0.5 text-[10px] font-semibold text-[#7bd0ff]">
                                {n.note_type}
                              </span>
                              <span className="font-semibold text-[#e1e2e8]">{n.title}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] text-[#88929b]">
                                {n.author} · {String(n.created_at).slice(0, 16)}
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.toggleClinicalNotePin(client.id, n.id);
                                  void loadDetail(client.id);
                                }}
                                title={n.pinned ? "Unpin note" : "Pin note to top"}
                                className="rounded p-1 text-[#88929b] hover:text-[#7bd0ff]"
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
                                className="rounded p-1 text-[#88929b] hover:text-[#ffb4ab]"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                          <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-[#bec8d2]">
                            {n.body}
                          </p>
                        </div>
                      ))
                  ) : (
                    <p className="text-xs text-[#88929b]">
                      {client.notes || "No clinical notes recorded yet. Add or dictate the first note above."}
                    </p>
                  )}
                </div>
              </section>

              {/* Vitals + Diagnoses/eMAR */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <section className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <HeartPulse className="h-4 w-4 text-[#4fdbc8]" />
                    <h3 className="font-serif text-xs font-semibold uppercase tracking-tight text-[#e1e2e8]">
                      Vitals Flowsheet
                    </h3>
                  </div>
                  <div className="mb-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="border border-[#3e4850] bg-[#191c20] p-2.5">
                      <div className="font-mono text-[10px] uppercase text-[#88929b]">Blood Pressure</div>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-[#e1e2e8] tabular-nums">
                        {vitals.bp ?? `${sysBp}/${diaBp} mmHg`}
                      </p>
                    </div>
                    <div className="border border-[#3e4850] bg-[#191c20] p-2.5">
                      <div className="font-mono text-[10px] uppercase text-[#88929b]">Heart Rate</div>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-[#7bd0ff] tabular-nums">
                        {vitals.hr ?? `${hr} bpm`}
                      </p>
                    </div>
                    <div className="border border-[#3e4850] bg-[#191c20] p-2.5">
                      <div className="font-mono text-[10px] uppercase text-[#88929b]">SpO2</div>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-[#4fdbc8] tabular-nums">
                        {vitals.spo2 ?? `${spo2}%`}
                      </p>
                    </div>
                    <div className="border border-[#3e4850] bg-[#191c20] p-2.5">
                      <div className="font-mono text-[10px] uppercase text-[#88929b]">Temperature</div>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-[#e1e2e8] tabular-nums">
                        {vitals.temp ?? `${temp} °F`}
                      </p>
                    </div>
                  </div>
                  <form onSubmit={handleSaveVitals} className="grid grid-cols-3 gap-2 text-xs">
                    <input value={sysBp} onChange={(e) => setSysBp(e.target.value)} placeholder="Sys BP" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={diaBp} onChange={(e) => setDiaBp(e.target.value)} placeholder="Dia BP" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={hr} onChange={(e) => setHr(e.target.value)} placeholder="HR" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={spo2} onChange={(e) => setSpo2(e.target.value)} placeholder="SpO2 %" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={temp} onChange={(e) => setTemp(e.target.value)} placeholder="Temp °F" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <button type="submit" className="rounded-none border border-[#3e4850] bg-[#0b0e12] font-semibold text-[#7bd0ff] hover:border-[#7bd0ff] hover:bg-[#272a2f]">
                      Save Vitals
                    </button>
                  </form>
                </section>

                <section className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <Pill className="h-4 w-4 text-[#7bd0ff]" />
                    <h3 className="font-serif text-xs font-semibold uppercase tracking-tight text-[#e1e2e8]">
                      ICD-10 Diagnoses & eMAR
                    </h3>
                  </div>
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {diagnoses.map((d, i) => (
                      <span key={i} className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1 text-[11px] text-[#e1e2e8]">
                        {typeof d === "string" ? d : JSON.stringify(d)}
                      </span>
                    ))}
                  </div>
                  <form onSubmit={handleAddDiagnosis} className="mb-3 flex gap-2 text-xs">
                    <input
                      value={newDx}
                      onChange={(e) => setNewDx(e.target.value)}
                      placeholder="Search or enter ICD-10 (e.g. I10 Essential Hypertension)"
                      className="flex-1 rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]"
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
                      className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 font-medium text-[#4fdbc8] hover:border-[#7bd0ff] hover:bg-[#272a2f]"
                    >
                      Lookup ICD-10
                    </button>
                    <button type="submit" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 font-semibold text-[#7bd0ff] hover:border-[#7bd0ff] hover:bg-[#272a2f]">
                      Add Dx
                    </button>
                  </form>
                  <div className="mb-2 max-h-24 space-y-1 overflow-y-auto">
                    {medications.map((m, i) => (
                      <div key={i} className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#bec8d2]">
                        {typeof m === "string" ? m : `${m.name ?? m.medication ?? "Med"} · ${m.dosage ?? ""}`}
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleLogMedPass} className="flex gap-2 text-xs">
                    <input value={medName} onChange={(e) => setMedName(e.target.value)} placeholder="Medication" className="flex-1 rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <input value={medDose} onChange={(e) => setMedDose(e.target.value)} placeholder="Schedule" className="w-28 rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                    <button type="submit" className="rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-3 py-1.5 font-semibold text-[#00354a] hover:bg-[#a7e0ff]">
                      Log MAR
                    </button>
                  </form>
                </section>
              </div>

              {/* Integrated Omnichannel Communications Feed for this Client */}
              <section className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4 text-xs">
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-[#7bd0ff]" />
                    <h3 className="font-serif text-xs font-semibold uppercase tracking-tight text-[#e1e2e8]">
                      Integrated Client Communications (VoIP · HIPAA Mail · SRFax · SMS)
                    </h3>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => setActiveView("voip")} className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1 text-[11px] text-[#4fdbc8] hover:border-[#7bd0ff] hover:bg-[#272a2f]">Open VoIP</button>
                    <button type="button" onClick={() => setActiveView("email")} className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1 text-[11px] text-[#7bd0ff] hover:border-[#7bd0ff] hover:bg-[#272a2f]">Open Mail</button>
                    <button type="button" onClick={() => setActiveView("fax")} className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1 text-[11px] text-[#d9b877] hover:border-[#7bd0ff] hover:bg-[#272a2f]">Open SRFax</button>
                  </div>
                </div>
                {clientComms.length === 0 ? (
                  <p className="text-[#88929b]">
                    No calls, emails, or faxes logged for {client.name} yet. Use Call, Email, or Fax MD above.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {clientComms.map((cm) => (
                      <div key={cm.id} className="rounded-none border border-[#3e4850] bg-[#0b0e12] p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded bg-[#7bd0ff]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#7bd0ff]">
                            {cm.channel}
                          </span>
                          <span className="font-mono text-[10px] text-[#88929b]">
                            {String(cm.created_at ?? "").slice(0, 16)}
                          </span>
                        </div>
                        <p className="mt-1 truncate font-semibold text-[#e1e2e8]">{cm.subject}</p>
                        <p className="mt-0.5 truncate text-[11px] text-[#88929b]">{cm.body}</p>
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
    <section className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Calculator className="h-4 w-4 text-[#7bd0ff]" />
          <h2 className="font-serif text-xs font-semibold uppercase tracking-tight text-[#e1e2e8]">
            T1019 Units ↔ Hours Medicaid Converter
          </h2>
        </div>
        <span className="rounded-md bg-[#0b0e12] px-2 py-0.5 font-mono text-[10px] text-[#88929b]">
          1 hr = 4 × 15-min units
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-none border border-[#3e4850] bg-[#0b0e12] p-3">
          <label className="block text-[11px] font-medium text-[#88929b]">
            T1019 Units / Week
          </label>
          <input
            type="number"
            min={0}
            value={units}
            onChange={(e) => handleUnitsChange(e.target.value)}
            className="mt-1 w-full bg-transparent font-mono text-xl font-bold text-[#7bd0ff] outline-none"
          />
        </div>
        <div className="rounded-none border border-[#3e4850] bg-[#0b0e12] p-3">
          <label className="block text-[11px] font-medium text-[#88929b]">
            Authorized Hours / Week
          </label>
          <input
            type="number"
            min={0}
            step={0.25}
            value={hours}
            onChange={(e) => handleHoursChange(e.target.value)}
            className="mt-1 w-full bg-transparent font-mono text-xl font-bold text-[#e1e2e8] outline-none"
          />
        </div>
        <div className="rounded-none border border-[#3e4850] bg-[#0b0e12] p-3">
          <label className="block text-[11px] font-medium text-[#88929b]">
            Unit Rate ($/15-min)
          </label>
          <input
            type="number"
            min={0}
            step={0.01}
            value={ratePerUnit}
            onChange={(e) => setRatePerUnit(e.target.value)}
            className="mt-1 w-full bg-transparent font-mono text-xl font-bold text-[#4fdbc8] outline-none"
          />
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 rounded-none border border-[#3e4850] bg-[#191c20] p-2.5 text-center text-xs">
        <div>
          <p className="text-[10px] uppercase text-[#88929b]">Per Day (7d)</p>
          <p className="font-mono font-semibold text-[#e1e2e8]">
            {(numHours / 7).toFixed(2)} hrs
          </p>
        </div>
        <div>
          <p className="text-[10px] uppercase text-[#88929b]">Weekly Billing</p>
          <p className="font-mono font-semibold text-[#4fdbc8]">
            ${weeklyRev.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
        <div>
          <p className="text-[10px] uppercase text-[#88929b]">52-Wk PA Value</p>
          <p className="font-mono font-semibold text-[#7bd0ff]">
            ${yearlyRev.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </p>
        </div>
      </div>
    </section>
  );
}
