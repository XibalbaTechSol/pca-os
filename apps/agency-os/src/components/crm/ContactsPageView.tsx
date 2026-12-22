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
import IconGrid from "@/components/shared/IconGrid";
import ViewSwitcher from "@/components/shared/ViewSwitcher";
import { useViewMode } from "@/hooks/useViewMode";
import { useVoiceDictation } from "@/hooks/useVoiceDictation";
import { api } from "@/lib/api";
import { initials } from "@/lib/format";
import { useAgencyStore } from "@/store/agencyStore";
import { AGENCY_NAME } from "@/config/agency";

const CATEGORIES = ["All", "Physician", "Payer", "Hospital", "Regulatory", "Caregiver"];
const LABEL_COLORS: Record<string, string> = {
  cyan: "bg-[#7bd0ff]/10 text-[#7bd0ff]",
  emerald: "bg-[#4fdbc8]/10 text-[#4fdbc8]",
  amber: "bg-[#d9b877]/10 text-[#d9b877]",
  rose: "bg-[#ffb4ab]/10 text-[#ffb4ab]",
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
  const [directoryView, setDirectoryView] = useViewMode("contacts-directory", "list", [
    "list",
    "icons",
  ]);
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

  const [loadError, setLoadError] = useState<string | null>(null);
  const loadContacts = async (cat?: string, lbl?: string) => {
    setLoading(true);
    setLoadError(null);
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
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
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
    try {
      await api.addContactLink(selected.id, {
        target_type: linkType,
        target_id: resolvedId,
        target_name: targetName,
        relationship: linkRel,
      });
      pushToast(`Linked ${selected.name} → ${targetName}`, "success");
      setLinkTargetId("");
      void loadContacts();
    } catch (err) {
      pushToast(`Add link failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 p-5 lg:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#3e4850] pb-4">        <div>
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">
            <Building2 className="h-3.5 w-3.5 text-[#7bd0ff]" />
            Contact Management · {AGENCY_NAME} · WI-PCA-44910
          </div>
          <h1 className="mt-1 font-serif text-lg font-semibold tracking-tight text-[#e1e2e8]">
            Contacts Directory
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#88929b]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, organization, phone..."
              className="w-64 rounded-none border border-[#3e4850] bg-[#0b0e12] py-1.5 pl-8 pr-2.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-1.5 rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-3 py-1.5 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            New Contact
          </button>
          <button
            type="button"
            onClick={() => void loadContacts()}
            className="rounded-none border border-[#3e4850] bg-[#272a2f] p-1.5 text-[#bec8d2] hover:border-[#7bd0ff] hover:text-[#e1e2e8]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#7bd0ff]" : ""}`} />
          </button>
        </div>
      </div>

      {loadError && (
        <div className="flex items-center justify-between gap-3 border border-rose-400/30 bg-rose-950/20 px-3 py-2 text-xs text-rose-200">
          <span>Could not load contacts: {loadError}</span>
          <button type="button" onClick={() => void loadContacts()} className="border border-rose-400/40 px-2 py-0.5 font-mono text-[10px] hover:bg-rose-500/15">
            Retry
          </button>
        </div>
      )}

      {/* 3-Pane Insightly Contacts Workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Filter Rail */}
        <aside className="space-y-4 rounded-none border border-[#3e4850] bg-[#1d2024] p-3.5 text-xs lg:col-span-2">
          <div className="flex items-center justify-between border-b border-[#3e4850] pb-2 font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">
            <span>Filters</span>
            <span className="tabular-nums">{visible.length}</span>
          </div>

          <div>
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#88929b]">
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
                  className={`flex w-full items-center justify-between rounded-none px-2.5 py-1.5 font-medium ${
                    categoryFilter === cat
                      ? "border border-[#7bd0ff]/40 bg-[#272a2f] text-[#7bd0ff]"
                      : "border border-transparent text-[#bec8d2] hover:bg-[#0b0e12] hover:text-[#e1e2e8]"
                  }`}
                >
                  <span>{cat}</span>
                </button>
              ))}
            </div>
          </div>

          {allLabels.length > 0 && (
            <div>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#88929b]">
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
                    !labelFilter ? "border border-[#7bd0ff] bg-[#7bd0ff] text-[#00354a]" : "border border-[#3e4850] bg-[#191c20] text-[#88929b] hover:border-[#7bd0ff]"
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
                      labelFilter === lbl ? "border border-[#7bd0ff] bg-[#7bd0ff] text-[#00354a]" : "border border-[#3e4850] bg-[#191c20] text-[#bec8d2] hover:border-[#7bd0ff]"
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
        <section className="rounded-none border border-[#3e4850] bg-[#1d2024] lg:col-span-4">
          <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">
              Contacts
            </span>
            <div className="flex items-center gap-2">
              <span className="border border-[#3e4850] bg-[#272a2f] px-1.5 py-0.5 font-mono text-[10px] text-[#bec8d2] tabular-nums">
                {visible.length}
              </span>
              <ViewSwitcher
                value={directoryView}
                onChange={setDirectoryView}
                modes={["list", "icons"]}
              />
            </div>
          </div>
          {directoryView === "list" ? (
          <div className="max-h-[620px] divide-y divide-[#3e4850] overflow-y-auto">
            {visible.map((c) => {
              const isSel = selected?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full border-l-2 px-3.5 py-2.5 text-left text-xs transition-colors ${
                    isSel
                      ? "border-l-[#7bd0ff] bg-[#272a2f] text-[#e1e2e8]"
                      : "border-l-transparent text-[#bec8d2] hover:bg-[#272a2f]/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{c.name}</span>
                    <span className="shrink-0 border border-[#3e4850] bg-[#272a2f] px-1.5 py-0.5 font-mono text-[10px] text-[#88929b]">
                      {c.category}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[#88929b]">
                    {c.organization ?? "Independent"} {c.role ? `· ${c.role}` : ""}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {(c.labels ?? []).slice(0, 3).map((l: any) => (
                      <span
                        key={l.label}
                        className={`rounded-none px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                          LABEL_COLORS[l.color] ?? LABEL_COLORS.cyan
                        }`}
                      >
                        #{l.label}
                      </span>
                    ))}
                    {(c.links ?? []).length > 0 && (
                      <span className="border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#4fdbc8]">
                        {c.links.length} link(s)
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          ) : (
            <IconGrid
              items={visible}
              getItemId={(c) => c.id}
              selectedId={selected?.id ?? null}
              onItemClick={(c) => setSelectedId(c.id)}
              emptyLabel="No contacts match the current filters"
              className="max-h-[620px] overflow-y-auto p-2"
              renderItem={(c) => (
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center border border-[#7bd0ff]/40 bg-[#7bd0ff]/10 font-mono text-[9px] font-bold text-[#7bd0ff]">
                      {initials(c.name)}
                    </span>
                    <span className="truncate text-[10px] font-medium text-[#e1e2e8]">
                      {c.name}
                    </span>
                  </div>
                  <p className="truncate text-[9px] text-[#88929b]">
                    {c.organization ?? "Independent"}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    <span className="border border-[#3e4850] bg-[#272a2f] px-1 py-0.5 font-mono text-[8px] text-[#88929b]">
                      {c.category}
                    </span>
                    {(c.labels ?? []).slice(0, 2).map((l: any) => (
                      <span
                        key={l.label}
                        className={`px-1 py-0.5 font-mono text-[8px] font-semibold ${
                          LABEL_COLORS[l.color] ?? LABEL_COLORS.cyan
                        }`}
                      >
                        #{l.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            />
          )}
        </section>

        {/* Right 360° Contact Detail View */}
        <section className="space-y-4 rounded-none border border-[#3e4850] bg-[#1d2024] p-5 text-xs lg:col-span-6">
          {selected ? (
            <>
              {/* Contact Header + Direct Call / Email / Fax */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#3e4850] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Building2 className="h-4 w-4 text-[#7bd0ff]" />
                    <h2 className="font-serif text-lg font-semibold tracking-tight text-[#e1e2e8]">{selected.name}</h2>
                    <span className="border border-[#7bd0ff]/50 bg-[#7bd0ff]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#7bd0ff]">
                      {selected.category}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[#88929b]">
                    {selected.organization ?? "Independent"} {selected.role ? `· ${selected.role}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await api.initiateCall({
                          recipient_phone: selected.phone || "(414) 555-0140",
                          recipient_name: selected.name,
                          call_reason: `Contacts 360 Call — ${selected.category}`,
                        });
                        pushToast(`VoIP call logged with ${selected.name} (${res.call_id})`, "success");
                      } catch (err) {
                        pushToast(`Call failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-none border border-[#3e4850] bg-[#272a2f] px-2.5 py-1.5 font-medium text-[#4fdbc8] hover:border-[#7bd0ff] hover:bg-[#3e4850]"
                  >
                    <PhoneCall className="h-3.5 w-3.5" />
                    Call
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api.sendEmail({
                          recipient: selected.email || "contact@agencyos.local",
                          recipient_name: selected.name,
                          subject: `[HIPAA] Care Coordination — ${selected.name}`,
                          body: `Direct HIPAA email from Contacts 360 View.`,
                        });
                        pushToast(`HIPAA email sent to ${selected.name}`, "success");
                      } catch (err) {
                        pushToast(`Send email failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-none border border-[#3e4850] bg-[#272a2f] px-2.5 py-1.5 font-medium text-[#7bd0ff] hover:border-[#7bd0ff] hover:bg-[#3e4850]"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Email
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await api.sendFax({
                          recipient_name: selected.name,
                          recipient_fax: selected.fax || "414-555-0148",
                          subject: `HIPAA Clinical Fax — ${selected.name}`,
                          body: `SRFax transmission from Contacts 360 View.`,
                        });
                        pushToast(`SRFax HIPAA fax (${res.status}) queued`, "success");
                      } catch (err) {
                        pushToast(`Send fax failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-none border border-[#3e4850] bg-[#272a2f] px-2.5 py-1.5 font-medium text-[#d9b877] hover:border-[#7bd0ff] hover:bg-[#3e4850]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Fax
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api.deleteContact(selected.id);
                        setSelectedId(null);
                        pushToast(`Deleted ${selected.name}`, "info");
                        void loadContacts();
                      } catch (err) {
                        pushToast(`Delete contact failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                      }
                    }}
                    className="rounded-none bg-[#0b0e12] p-1.5 text-[#88929b] hover:text-[#ffb4ab]"
                    aria-label={`Delete contact ${selected.name}`}
                    title={`Delete contact ${selected.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Contact Details Grid */}
              <div className="space-y-2 border-y border-[#3e4850] py-3">
                <div className="flex justify-between gap-4"><span className="text-[#88929b]">Direct Phone</span> <span className="font-mono text-[#e1e2e8] tabular-nums">{selected.phone ?? "—"}</span></div>
                <div className="flex justify-between gap-4"><span className="text-[#88929b]">HIPAA Fax</span> <span className="font-mono text-[#e1e2e8] tabular-nums">{selected.fax ?? "—"}</span></div>
                <div className="flex justify-between gap-4"><span className="text-[#88929b]">Email</span> <span className="truncate text-[#e1e2e8]">{selected.email ?? "—"}</span></div>
                <div className="flex justify-between gap-4"><span className="text-[#88929b]">Practice Address</span> <span className="flex items-center gap-1 text-right text-[#e1e2e8]"><MapPin className="h-3 w-3 shrink-0 text-[#88929b]" />{selected.address ?? "—"}</span></div>
              </div>

              {/* Labels Section */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#88929b]">
                  <Tag className="h-3.5 w-3.5 text-[#7bd0ff]" />
                  Labels
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(selected.labels ?? []).map((l: any) => (
                    <span key={l.label} className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${LABEL_COLORS[l.color] ?? LABEL_COLORS.cyan}`}>
                      #{l.label}
                      <button type="button" onClick={async () => { try { await api.removeContactLabel(selected.id, l.label); void loadContacts(); } catch (err) { pushToast(`Remove label failed: ${err instanceof Error ? err.message : String(err)}`, "error"); } }}>
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input value={labelInput} onChange={(e) => setLabelInput(e.target.value)} placeholder="Add label (e.g. Fast F2F Fax)..." className="flex-1 rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                  <select value={labelColor} onChange={(e) => setLabelColor(e.target.value)} className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2 py-1.5 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]">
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
                      try {
                        await api.addContactLabel(selected.id, labelInput.trim(), labelColor);
                        setLabelInput("");
                        void loadContacts();
                      } catch (err) {
                        pushToast(`Add label failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                      }
                    }}
                    className="rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-3 py-1.5 font-semibold text-[#00354a]"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Linked Records Section */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#88929b]">
                  <Link2 className="h-3.5 w-3.5 text-[#4fdbc8]" />
                  Linked Clients, PCWs & Contacts
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(selected.links ?? []).map((lk: any) => (
                    <span key={lk.id} className="inline-flex items-center gap-1.5 rounded-none bg-[#0b0e12] px-2.5 py-1 text-[11px] text-[#e1e2e8]">
                      <button
                        type="button"
                        onClick={() => {
                          if (lk.target_type === "client") openClientEhr(lk.target_id);
                          else if (lk.target_type === "staff") openStaffCrm(lk.target_id);
                          else if (lk.target_type === "contact") setSelectedId(lk.target_id);
                        }}
                        className="hover:text-[#7bd0ff]"
                      >
                        <span className="uppercase text-[#88929b]">{lk.target_type}:</span> <strong>{lk.target_name}</strong> ({lk.relationship})
                      </button>
                      <button type="button" onClick={async () => { try { await api.removeContactLink(selected.id, lk.id); void loadContacts(); } catch (err) { pushToast(`Remove link failed: ${err instanceof Error ? err.message : String(err)}`, "error"); } }} className="text-[#88929b] hover:text-[#ffb4ab]" aria-label={`Remove link ${lk.target_name ?? lk.id}`} title={`Remove link ${lk.target_name ?? lk.id}`}>
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                  <select value={linkType} onChange={(e) => { setLinkType(e.target.value as any); setLinkTargetId(""); }} className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2 py-1.5 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]">
                    <option value="client">Client</option>
                    <option value="staff">PCW / Staff</option>
                    <option value="contact">Contact</option>
                  </select>
                  <select value={linkTargetId} onChange={(e) => setLinkTargetId(e.target.value)} className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2 py-1.5 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]">
                    {linkType === "client" && (dashboard?.new_clients ?? []).map((cl) => <option key={cl.id} value={cl.id}>{cl.name}</option>)}
                    {linkType === "staff" && staff.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
                    {linkType === "contact" && contacts.filter((ct) => ct.id !== selected.id).map((ct) => <option key={ct.id} value={ct.id}>{ct.name}</option>)}
                  </select>
                  <select value={linkRel} onChange={(e) => setLinkRel(e.target.value)} className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2 py-1.5 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]">
                    {RELATIONSHIPS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <button type="button" onClick={() => void handleAddLink()} className="rounded-none border border-[#4fdbc8] bg-[#4fdbc8] px-3 py-1.5 font-semibold text-[#00201c]">
                    Link
                  </button>
                </div>
              </div>

              {/* Insightly Notes Section with Voice-to-Text */}
              <div className="space-y-2 border-t border-[#3e4850] pt-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#88929b]">
                  <FileText className="h-3.5 w-3.5 text-[#7bd0ff]" />
                  Notes ({(selected.crm_notes ?? []).length})
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} placeholder="Note Title" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
                  <select value={noteCat} onChange={(e) => setNoteCat(e.target.value)} className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]">
                    <option value="Call Summary">Call Summary</option>
                    <option value="Referral Note">Referral Note</option>
                    <option value="Physician Coordination">Physician Coordination</option>
                    <option value="MCO / Payer Update">MCO / Payer Update</option>
                  </select>
                </div>
                <textarea rows={2} value={noteBody} onChange={(e) => setNoteBody(e.target.value)} placeholder="Write or dictate Insightly-style note..." className="w-full rounded-none bg-[#0b0e12] p-2 text-[#e1e2e8] outline-none focus:border-[#7bd0ff]" />
                <div className="flex items-center justify-between">
                  <button type="button" onClick={dictation.toggle} className={`inline-flex items-center gap-1 rounded-none px-2.5 py-1 text-[11px] font-medium ${dictation.listening ? "bg-rose-500/20 text-[#ffb4ab]" : "border border-[#3e4850] bg-[#191c20] text-[#bec8d2] hover:border-[#7bd0ff]"}`}>
                    {dictation.listening ? <MicOff className="h-3 w-3 animate-pulse" /> : <Mic className="h-3 w-3 text-[#7bd0ff]" />}
                    {dictation.listening ? "Stop Dictation" : "Voice-to-Text"}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!noteBody.trim()) return;
                      try {
                        await api.addContactNote(selected.id, {
                          title: noteTitle.trim() || noteCat,
                          category: noteCat,
                          body: noteBody.trim(),
                        });
                        setNoteTitle("");
                        setNoteBody("");
                        void loadContacts();
                      } catch (err) {
                        pushToast(`Add note failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-3 py-1.5 font-semibold text-[#00354a]"
                  >
                    <Plus className="h-3 w-3" />
                    Add Note
                  </button>
                </div>
                <div className="max-h-40 space-y-1.5 overflow-y-auto">
                  {(selected.crm_notes ?? []).map((n: any) => (
                    <div key={n.id} className={`rounded-none bg-[#0b0e12] p-2.5 ${n.pinned ? "border border-[#7bd0ff]/40" : ""}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          {Boolean(n.pinned) && <Pin className="h-3 w-3 text-[#7bd0ff]" />}
                          <span className="font-semibold text-[#e1e2e8]">{n.title}</span>
                          <span className="rounded bg-[#7bd0ff]/10 px-1.5 py-0.5 text-[9px] text-[#7bd0ff]">{n.category}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={async () => { try { await api.toggleContactNotePin(selected.id, n.id); void loadContacts(); } catch (err) { pushToast(`Pin note failed: ${err instanceof Error ? err.message : String(err)}`, "error"); } }} className="text-[#88929b] hover:text-[#7bd0ff]"><Pin className="h-3 w-3" /></button>
                          <button type="button" onClick={async () => { try { await api.deleteContactNote(selected.id, n.id); void loadContacts(); } catch (err) { pushToast(`Delete note failed: ${err instanceof Error ? err.message : String(err)}`, "error"); } }} className="text-[#88929b] hover:text-[#ffb4ab]"><Trash2 className="h-3 w-3" /></button>
                        </div>
                      </div>
                      <p className="mt-1 text-[#bec8d2]">{n.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <p className="py-12 text-center text-[#88929b]">Select a contact to view its 360° profile.</p>
          )}
        </section>
      </div>

      {/* New Contact Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0e12]/80 p-4">
          <div className="w-full max-w-lg rounded-none border border-[#3e4850] bg-[#1d2024] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#e1e2e8]">Add New Directory Contact (or Doctor by NPI)</h2>
              <button type="button" onClick={() => setShowNewModal(false)} className="text-[#88929b] hover:text-[#e1e2e8]"><X className="h-4 w-4" /></button>
            </div>
            {/* Auto-Fill Doctor by 10-Digit NPI */}
            <div className="mb-3 flex gap-2 rounded-none border border-[#3e4850] bg-[#191c20] p-2.5 text-xs">
              <input
                value={modalNpi}
                onChange={(e) => setModalNpi(e.target.value)}
                placeholder="Auto-fill doctor by 10-digit NPI..."
                className="flex-1 rounded-none bg-[#0b0e12] px-2.5 py-1.5 font-mono text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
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
                className="rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-3 py-1.5 font-semibold text-[#00354a] hover:bg-[#38bdf8] disabled:opacity-50"
              >
                {npiLoading ? "Looking up..." : "Auto-Fill NPI"}
              </button>
            </div>
            <form onSubmit={handleCreateContact} className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
              <input required value={newForm.name} onChange={(e) => setNewForm((s) => ({ ...s, name: e.target.value }))} placeholder="Contact Name *" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff] outline-none focus:border-[#7bd0ff]" />
              <select value={newForm.category} onChange={(e) => setNewForm((s) => ({ ...s, category: e.target.value }))} className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]">
                {CATEGORIES.filter((c) => c !== "All").map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input value={newForm.organization} onChange={(e) => setNewForm((s) => ({ ...s, organization: e.target.value }))} placeholder="Organization / Clinic" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]" />
              <input value={newForm.role} onChange={(e) => setNewForm((s) => ({ ...s, role: e.target.value }))} placeholder="Role / Specialty" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]" />
              <input value={newForm.phone} onChange={(e) => setNewForm((s) => ({ ...s, phone: e.target.value }))} placeholder="Phone" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]" />
              <input value={newForm.fax} onChange={(e) => setNewForm((s) => ({ ...s, fax: e.target.value }))} placeholder="HIPAA Fax" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]" />
              <input value={newForm.email} onChange={(e) => setNewForm((s) => ({ ...s, email: e.target.value }))} placeholder="Email" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]" />
              <AddressAutocompleteInput
                value={newForm.address}
                onChange={(val) => setNewForm((s) => ({ ...s, address: val }))}
                placeholder="Full Street Address (Auto-fill)"
                className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff] outline-none focus:border-[#7bd0ff]"
              />
              <input value={newForm.labelsText} onChange={(e) => setNewForm((s) => ({ ...s, labelsText: e.target.value }))} placeholder="Labels (comma-separated, e.g. Fast F2F, VIP)" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] sm:col-span-2" />
              <div className="flex justify-end gap-2 sm:col-span-2">
                <button type="button" onClick={() => setShowNewModal(false)} className="rounded-none border border-[#3e4850] bg-[#191c20] px-3.5 py-2 text-[#bec8d2]">Cancel</button>
                <button type="submit" className="rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-4 py-2 font-semibold text-[#00354a]">Create Contact</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
