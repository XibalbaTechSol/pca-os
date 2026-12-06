import {
  Building2,
  FileText,
  Link2,
  Mail,
  MapPin,
  Mic,
  MicOff,
  PhoneCall,
  Pin,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import AddressAutocompleteInput from "@/components/shared/AddressAutocompleteInput";
import { useVoiceDictation } from "@/hooks/useVoiceDictation";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

const CATEGORIES = ["All", "Physician", "Payer", "Hospital", "Regulatory", "Caregiver"];
const LABEL_COLORS: Record<string, string> = {
  cyan: "bg-[#0ea5e9]/15 text-[#38bdf8]",
  emerald: "bg-emerald-400/15 text-emerald-400",
  amber: "bg-amber-400/15 text-amber-400",
  rose: "bg-rose-400/15 text-rose-400",
  violet: "bg-violet-400/15 text-violet-400",
};
const RELATIONSHIPS = [
  "Primary Care Physician",
  "MCO Care Manager",
  "POA / Legal Guardian",
  "Hospital Discharge Planner",
  "Emergency Contact",
  "Supervising RN",
  "Referral Source",
];

export default function ContactsPageView() {
  const { dashboard, openClientEhr, openStaffCrm, selectedContactId, pushToast } = useAgencyStore();
  const [contacts, setContacts] = useState<Array<Record<string, any>>>([]);
  const [staff, setStaff] = useState<Array<Record<string, any>>>([]);
  const [allLabels, setAllLabels] = useState<string[]>([]);
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [labelFilter, setLabelFilter] = useState("");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(selectedContactId);
  const [loading, setLoading] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [modalNpi, setModalNpi] = useState("");
  const [npiLoading, setNpiLoading] = useState(false);

  // New Contact form
  const [newForm, setNewForm] = useState({
    name: "",
    category: "Physician",
    organization: "",
    role: "",
    phone: "",
    fax: "",
    email: "",
    address: "",
    notes: "",
    labelsText: "",
  });

  // 360 Detail actions
  const [labelInput, setLabelInput] = useState("");
  const [labelColor, setLabelColor] = useState("cyan");
  const [linkType, setLinkType] = useState<"client" | "staff" | "contact">("client");
  const [linkTargetId, setLinkTargetId] = useState("");
  const [linkRel, setLinkRel] = useState("Primary Care Physician");

  const [noteTitle, setNoteTitle] = useState("");
  const [noteCat, setNoteCat] = useState("Call Summary");
  const [noteBody, setNoteBody] = useState("");
  const dictation = useVoiceDictation((spoken) =>
    setNoteBody((prev) => (prev ? `${prev} ${spoken}` : spoken)),
  );

  const loadContacts = async (cat?: string, lbl?: string) => {
    setLoading(true);
    try {
      const cVal = cat !== undefined ? cat : categoryFilter;
      const lVal = lbl !== undefined ? lbl : labelFilter;
      const [cRes, sRes] = await Promise.all([
        api.getContacts(cVal === "All" ? undefined : cVal, lVal || undefined),
        api.getStaff(),
      ]);
      const list = cRes.contacts ?? [];
      setContacts(list);
      setStaff(sRes.staff ?? []);
      if (cRes.all_labels) setAllLabels(cRes.all_labels);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadContacts();
  }, []);

  useEffect(() => {
    if (selectedContactId) setSelectedId(selectedContactId);
  }, [selectedContactId]);

  const visible = contacts.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return `${c.name ?? ""} ${c.organization ?? ""} ${c.phone ?? ""} ${c.email ?? ""} ${c.fax ?? ""}`
      .toLowerCase()
      .includes(q);
  });

  const selected = visible.find((c) => c.id === selectedId) ?? visible[0] ?? null;

  const handleCreateContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.name.trim()) return;
    try {
      const labels = newForm.labelsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.createContact({
        name: newForm.name.trim(),
        category: newForm.category,
        organization: newForm.organization.trim() || undefined,
        role: newForm.role.trim() || undefined,
        phone: newForm.phone.trim() || undefined,
        fax: newForm.fax.trim() || undefined,
        email: newForm.email.trim() || undefined,
        address: newForm.address.trim() || undefined,
        notes: newForm.notes.trim() || undefined,
        labels,
      });
      pushToast(`Added ${newForm.name} to Contacts Directory`, "success");
      setShowNewModal(false);
      setNewForm({
        name: "",
        category: "Physician",
        organization: "",
        role: "",
        phone: "",
        fax: "",
        email: "",
        address: "",
        notes: "",
        labelsText: "",
      });
      await loadContacts();
      if (res.id) setSelectedId(res.id);
    } catch (err) {
      pushToast(`Create failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleAddLink = async () => {
    if (!selected) return;
    const clients = dashboard?.new_clients ?? [];
    let resolvedId = linkTargetId;
    let targetName = "";
    if (linkType === "client") {
      const t = clients.find((c) => c.id === linkTargetId) ?? clients[0];
      if (!t) return;
      resolvedId = t.id;
      targetName = t.name;
    } else if (linkType === "staff") {
      const t = staff.find((s) => s.id === linkTargetId) ?? staff[0];
      if (!t) return;
      resolvedId = t.id;
      targetName = t.name;
    } else {
      const t = contacts.find((c) => c.id === linkTargetId && c.id !== selected.id) ?? contacts.find((c) => c.id !== selected.id);
      if (!t) return;
      resolvedId = t.id;
      targetName = t.name;
    }
    await api.addContactLink(selected.id, {
      target_type: linkType,
      target_id: resolvedId,
      target_name: targetName,
      relationship: linkRel,
    });
    pushToast(`Linked ${selected.name} → ${targetName}`, "success");
    setLinkTargetId("");
    void loadContacts();
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 p-5 lg:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-[#0ea5e9]">
            Insightly-Style Relationship Directory
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100">
            Contacts Directory & 360° Relationship View
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0ea5e9] px-3.5 py-2 text-xs font-semibold text-[#04131c] hover:bg-[#38bdf8]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            New Contact
          </button>
          <button
            type="button"
            onClick={() => void loadContacts()}
            className="rounded-xl bg-zinc-800 p-2 text-zinc-400 hover:text-zinc-100"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#0ea5e9]" : ""}`} />
          </button>
        </div>
      </div>

      {/* 3-Pane Insightly Contacts Workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Filter Rail */}
        <aside className="space-y-4 rounded-2xl bg-zinc-800 p-3.5 text-xs lg:col-span-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search contacts..."
              className="w-full rounded-xl bg-zinc-900 py-1.5 pl-8 pr-2.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#0ea5e9]"
            />
          </div>

          <div>
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Categories
            </p>
            <div className="space-y-1">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(cat);
                    void loadContacts(cat, labelFilter);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 font-medium ${
                    categoryFilter === cat
                      ? "bg-[#00364b] text-[#38bdf8]"
                      : "text-zinc-300 hover:bg-zinc-900"
                  }`}
                >
                  <span>{cat}</span>
                </button>
              ))}
            </div>
          </div>

          {allLabels.length > 0 && (
            <div>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Labels
              </p>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setLabelFilter("");
                    void loadContacts(categoryFilter, "");
                  }}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                    !labelFilter ? "bg-[#0ea5e9] text-black" : "bg-zinc-900 text-zinc-400"
                  }`}
                >
                  All
                </button>
                {allLabels.map((lbl) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => {
                      setLabelFilter(lbl);
                      void loadContacts(categoryFilter, lbl);
                    }}
                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                      labelFilter === lbl ? "bg-[#0ea5e9] text-black" : "bg-zinc-900 text-zinc-300"
                    }`}
                  >
                    #{lbl}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Center Contacts List */}
        <section className="rounded-2xl bg-zinc-800 p-3 lg:col-span-4">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Contacts ({visible.length})
            </span>
          </div>
          <div className="max-h-[620px] space-y-1.5 overflow-y-auto pr-1">
            {visible.map((c) => {
              const isSel = selected?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full rounded-xl p-3 text-left text-xs transition ${
                    isSel
                      ? "bg-[#00364b] text-slate-100 ring-1 ring-[#0ea5e9]"
                      : "bg-zinc-900 text-zinc-200 hover:bg-zinc-700/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold">{c.name}</span>
                    <span className="shrink-0 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                      {c.category}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                    {c.organization ?? "Independent"} {c.role ? `· ${c.role}` : ""}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {(c.labels ?? []).slice(0, 3).map((l: any) => (
                      <span
                        key={l.label}
                        className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                          LABEL_COLORS[l.color] ?? LABEL_COLORS.cyan
                        }`}
                      >
                        #{l.label}
                      </span>
                    ))}
                    {(c.links ?? []).length > 0 && (
                      <span className="rounded bg-emerald-400/12 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-400">
                        {c.links.length} link(s)
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right 360° Contact Detail View */}
        <section className="space-y-4 rounded-2xl bg-zinc-800 p-5 text-xs lg:col-span-6">
          {selected ? (
            <>
              {/* Contact Header + Direct Call / Email / Fax */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-400/15 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-[#0ea5e9]" />
                    <h2 className="text-lg font-bold text-slate-100">{selected.name}</h2>
                    <span className="rounded-md bg-[#0ea5e9]/15 px-2 py-0.5 text-[10px] font-semibold text-[#38bdf8]">
                      {selected.category}
                    </span>
                  </div>
                  <p className="mt-0.5 text-zinc-400">
                    {selected.organization ?? "Independent"} {selected.role ? `· ${selected.role}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await api.initiateCall({
                        recipient_phone: selected.phone || "(414) 555-0140",
                        recipient_name: selected.name,
                        call_reason: `Contacts 360 Call — ${selected.category}`,
                      });
                      pushToast(`VoIP call logged with ${selected.name} (${res.call_id})`, "success");
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-2.5 py-1.5 font-medium text-emerald-400 hover:bg-zinc-700"
                  >
                    <PhoneCall className="h-3.5 w-3.5" />
                    Call
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.sendEmail({
                        recipient: selected.email || "contact@agencyos.local",
                        recipient_name: selected.name,
                        subject: `[HIPAA] Care Coordination — ${selected.name}`,
                        body: `Direct HIPAA email from Contacts 360 View.`,
                      });
                      pushToast(`HIPAA email sent to ${selected.name}`, "success");
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-2.5 py-1.5 font-medium text-[#38bdf8] hover:bg-zinc-700"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Email
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await api.sendFax({
                        recipient_name: selected.name,
                        recipient_fax: selected.fax || "414-555-0148",
                        subject: `HIPAA Clinical Fax — ${selected.name}`,
                        body: `SRFax transmission from Contacts 360 View.`,
                      });
                      pushToast(`SRFax HIPAA fax (${res.status}) queued`, "success");
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-2.5 py-1.5 font-medium text-amber-400 hover:bg-zinc-700"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Fax
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.deleteContact(selected.id);
                      setSelectedId(null);
                      pushToast(`Deleted ${selected.name}`, "info");
                      void loadContacts();
                    }}
                    className="rounded-xl bg-zinc-900 p-1.5 text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Contact Details Grid */}
              <div className="grid grid-cols-1 gap-2 rounded-xl bg-zinc-900 p-3 sm:grid-cols-2">
                <div><span className="text-zinc-500">Phone:</span> <span className="font-mono text-zinc-200">{selected.phone ?? "—"}</span></div>
                <div><span className="text-zinc-500">HIPAA Fax:</span> <span className="font-mono text-zinc-200">{selected.fax ?? "—"}</span></div>
                <div><span className="text-zinc-500">Email:</span> <span className="text-zinc-200">{selected.email ?? "—"}</span></div>
                <div className="flex items-center gap-1"><MapPin className="h-3 w-3 text-zinc-500" /> <span className="text-zinc-200">{selected.address ?? "—"}</span></div>
              </div>

              {/* Labels Section */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <Tag className="h-3.5 w-3.5 text-[#0ea5e9]" />
                  Labels
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(selected.labels ?? []).map((l: any) => (
                    <span key={l.label} className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${LABEL_COLORS[l.color] ?? LABEL_COLORS.cyan}`}>
                      #{l.label}
                      <button type="button" onClick={async () => { await api.removeContactLabel(selected.id, l.label); void loadContacts(); }}>
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input value={labelInput} onChange={(e) => setLabelInput(e.target.value)} placeholder="Add label (e.g. Fast F2F Fax)..." className="flex-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#0ea5e9]" />
                  <select value={labelColor} onChange={(e) => setLabelColor(e.target.value)} className="rounded-lg bg-zinc-900 px-2 py-1.5 text-zinc-200">
                    <option value="cyan">Cyan</option>
                    <option value="emerald">Emerald</option>
                    <option value="amber">Amber</option>
                    <option value="rose">Rose</option>
                    <option value="violet">Violet</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!labelInput.trim()) return;
                      await api.addContactLabel(selected.id, labelInput.trim(), labelColor);
                      setLabelInput("");
                      void loadContacts();
                    }}
                    className="rounded-lg bg-[#0ea5e9] px-3 py-1.5 font-semibold text-black"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Linked Records Section */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <Link2 className="h-3.5 w-3.5 text-emerald-400" />
                  Linked Clients, PCWs & Contacts
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(selected.links ?? []).map((lk: any) => (
                    <span key={lk.id} className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-200">
                      <button
                        type="button"
                        onClick={() => {
                          if (lk.target_type === "client") openClientEhr(lk.target_id);
                          else if (lk.target_type === "staff") openStaffCrm(lk.target_id);
                          else if (lk.target_type === "contact") setSelectedId(lk.target_id);
                        }}
                        className="hover:text-[#38bdf8]"
                      >
                        <span className="uppercase text-zinc-500">{lk.target_type}:</span> <strong>{lk.target_name}</strong> ({lk.relationship})
                      </button>
                      <button type="button" onClick={async () => { await api.removeContactLink(selected.id, lk.id); void loadContacts(); }} className="text-zinc-500 hover:text-rose-400">
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                  <select value={linkType} onChange={(e) => { setLinkType(e.target.value as any); setLinkTargetId(""); }} className="rounded-lg bg-zinc-900 px-2 py-1.5 text-zinc-200">
                    <option value="client">Client</option>
                    <option value="staff">PCW / Staff</option>
                    <option value="contact">Contact</option>
                  </select>
                  <select value={linkTargetId} onChange={(e) => setLinkTargetId(e.target.value)} className="rounded-lg bg-zinc-900 px-2 py-1.5 text-zinc-200">
                    {linkType === "client" && (dashboard?.new_clients ?? []).map((cl) => <option key={cl.id} value={cl.id}>{cl.name}</option>)}
                    {linkType === "staff" && staff.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
                    {linkType === "contact" && contacts.filter((ct) => ct.id !== selected.id).map((ct) => <option key={ct.id} value={ct.id}>{ct.name}</option>)}
                  </select>
                  <select value={linkRel} onChange={(e) => setLinkRel(e.target.value)} className="rounded-lg bg-zinc-900 px-2 py-1.5 text-zinc-200">
                    {RELATIONSHIPS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <button type="button" onClick={() => void handleAddLink()} className="rounded-lg bg-emerald-400 px-3 py-1.5 font-semibold text-black">
                    Link
                  </button>
                </div>
              </div>

              {/* Insightly Notes Section with Voice-to-Text */}
              <div className="space-y-2 border-t border-slate-400/15 pt-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <FileText className="h-3.5 w-3.5 text-[#0ea5e9]" />
                  Notes ({(selected.crm_notes ?? []).length})
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} placeholder="Note Title" className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#0ea5e9]" />
                  <select value={noteCat} onChange={(e) => setNoteCat(e.target.value)} className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-zinc-200">
                    <option value="Call Summary">Call Summary</option>
                    <option value="Referral Note">Referral Note</option>
                    <option value="Physician Coordination">Physician Coordination</option>
                    <option value="MCO / Payer Update">MCO / Payer Update</option>
                  </select>
                </div>
                <textarea rows={2} value={noteBody} onChange={(e) => setNoteBody(e.target.value)} placeholder="Write or dictate Insightly-style note..." className="w-full rounded-lg bg-zinc-900 p-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#0ea5e9]" />
                <div className="flex items-center justify-between">
                  <button type="button" onClick={dictation.toggle} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium ${dictation.listening ? "bg-rose-500/20 text-rose-400" : "bg-zinc-900 text-zinc-300"}`}>
                    {dictation.listening ? <MicOff className="h-3 w-3 animate-pulse" /> : <Mic className="h-3 w-3 text-[#0ea5e9]" />}
                    {dictation.listening ? "Stop Dictation" : "Voice-to-Text"}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!noteBody.trim()) return;
                      await api.addContactNote(selected.id, {
                        title: noteTitle.trim() || noteCat,
                        category: noteCat,
                        body: noteBody.trim(),
                      });
                      setNoteTitle("");
                      setNoteBody("");
                      void loadContacts();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0ea5e9] px-3 py-1.5 font-semibold text-black"
                  >
                    <Plus className="h-3 w-3" />
                    Add Note
                  </button>
                </div>
                <div className="max-h-40 space-y-1.5 overflow-y-auto">
                  {(selected.crm_notes ?? []).map((n: any) => (
                    <div key={n.id} className={`rounded-lg bg-zinc-900 p-2.5 ${n.pinned ? "ring-1 ring-[#0ea5e9]/40" : ""}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          {Boolean(n.pinned) && <Pin className="h-3 w-3 text-[#0ea5e9]" />}
                          <span className="font-semibold text-zinc-100">{n.title}</span>
                          <span className="rounded bg-[#0ea5e9]/15 px-1.5 py-0.5 text-[9px] text-[#38bdf8]">{n.category}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={async () => { await api.toggleContactNotePin(selected.id, n.id); void loadContacts(); }} className="text-zinc-500 hover:text-[#0ea5e9]"><Pin className="h-3 w-3" /></button>
                          <button type="button" onClick={async () => { await api.deleteContactNote(selected.id, n.id); void loadContacts(); }} className="text-zinc-500 hover:text-rose-400"><Trash2 className="h-3 w-3" /></button>
                        </div>
                      </div>
                      <p className="mt-1 text-zinc-300">{n.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <p className="py-12 text-center text-zinc-500">Select a contact to view its 360° profile.</p>
          )}
        </section>
      </div>

      {/* New Contact Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-zinc-900 p-5 ring-1 ring-slate-400/20">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-100">Add New Directory Contact (or Doctor by NPI)</h2>
              <button type="button" onClick={() => setShowNewModal(false)} className="text-zinc-400 hover:text-zinc-100"><X className="h-4 w-4" /></button>
            </div>
            {/* Auto-Fill Doctor by 10-Digit NPI */}
            <div className="mb-3 flex gap-2 rounded-xl bg-zinc-800/80 p-2.5 text-xs">
              <input
                value={modalNpi}
                onChange={(e) => setModalNpi(e.target.value)}
                placeholder="Auto-fill doctor by 10-digit NPI..."
                className="flex-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 font-mono text-zinc-100 outline-none focus:ring-1 focus:ring-[#0ea5e9]"
              />
              <button
                type="button"
                disabled={npiLoading}
                onClick={async () => {
                  const digits = modalNpi.replace(/\D/g, "");
                  if (digits.length !== 10) {
                    pushToast("Enter a 10-digit NPI", "error");
                    return;
                  }
                  setNpiLoading(true);
                  try {
                    const p = await api.lookupNpi(digits);
                    const addr = [p.address_line1, `${p.city ?? ""}, ${p.state ?? "WI"} ${p.zip ?? ""}`]
                      .filter(Boolean)
                      .join(", ");
                    setNewForm({
                      name: p.provider_name ?? "",
                      category: "Physician",
                      organization: p.organization_name ?? "",
                      role: p.taxonomy_desc ?? "",
                      phone: p.phone ?? "",
                      fax: p.fax ?? "",
                      email: "",
                      address: addr,
                      notes: `NPI: ${p.npi} · License: ${p.state_license_number ?? "Verified"}`,
                      labelsText: "NPI-Verified, Physician",
                    });
                    pushToast(`Auto-filled ${p.provider_name} from CMS NPPES`, "success");
                  } catch (err) {
                    pushToast(`NPI lookup failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                  } finally {
                    setNpiLoading(false);
                  }
                }}
                className="rounded-lg bg-[#0ea5e9] px-3 py-1.5 font-semibold text-black hover:bg-[#38bdf8] disabled:opacity-50"
              >
                {npiLoading ? "Looking up..." : "Auto-Fill NPI"}
              </button>
            </div>
            <form onSubmit={handleCreateContact} className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
              <input required value={newForm.name} onChange={(e) => setNewForm((s) => ({ ...s, name: e.target.value }))} placeholder="Contact Name *" className="rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#0ea5e9]" />
              <select value={newForm.category} onChange={(e) => setNewForm((s) => ({ ...s, category: e.target.value }))} className="rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100">
                {CATEGORIES.filter((c) => c !== "All").map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input value={newForm.organization} onChange={(e) => setNewForm((s) => ({ ...s, organization: e.target.value }))} placeholder="Organization / Clinic" className="rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100" />
              <input value={newForm.role} onChange={(e) => setNewForm((s) => ({ ...s, role: e.target.value }))} placeholder="Role / Specialty" className="rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100" />
              <input value={newForm.phone} onChange={(e) => setNewForm((s) => ({ ...s, phone: e.target.value }))} placeholder="Phone" className="rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100" />
              <input value={newForm.fax} onChange={(e) => setNewForm((s) => ({ ...s, fax: e.target.value }))} placeholder="HIPAA Fax" className="rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100" />
              <input value={newForm.email} onChange={(e) => setNewForm((s) => ({ ...s, email: e.target.value }))} placeholder="Email" className="rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100" />
              <AddressAutocompleteInput
                value={newForm.address}
                onChange={(val) => setNewForm((s) => ({ ...s, address: val }))}
                placeholder="Full Street Address (Auto-fill)"
                className="w-full rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#0ea5e9]"
              />
              <input value={newForm.labelsText} onChange={(e) => setNewForm((s) => ({ ...s, labelsText: e.target.value }))} placeholder="Labels (comma-separated, e.g. Fast F2F, VIP)" className="rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100 sm:col-span-2" />
              <div className="flex justify-end gap-2 sm:col-span-2">
                <button type="button" onClick={() => setShowNewModal(false)} className="rounded-xl bg-zinc-800 px-3.5 py-2 text-zinc-300">Cancel</button>
                <button type="submit" className="rounded-xl bg-[#0ea5e9] px-4 py-2 font-semibold text-black">Create Contact</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
