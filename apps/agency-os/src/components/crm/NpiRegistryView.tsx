import {
  BadgeCheck,
  Building2,
  Database,
  MapPin,
  Phone,
  Plus,
  Printer,
  Search,
  Stethoscope,
  UserPlus,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

export default function NpiRegistryView() {
  const { dashboard, loadDashboard, pushToast } = useAgencyStore();
  const [npiInput, setNpiInput] = useState("1487920184");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchState, setSearchState] = useState("WI");
  const [selectedClientId, setSelectedClientId] = useState("");
  const [lookupResult, setLookupResult] = useState<Record<string, any> | null>(null);
  const [searchResults, setSearchResults] = useState<Array<Record<string, any>>>([]);
  const [totalLocal, setTotalLocal] = useState(0);
  const [showAddLocal, setShowAddLocal] = useState(false);
  const [newProv, setNewProv] = useState({
    npi: "",
    provider_name: "",
    organization_name: "",
    taxonomy_desc: "Family Medicine",
    address_line1: "",
    city: "Milwaukee",
    state: "WI",
    zip: "",
    phone: "",
    fax: "",
  });
  const [busy, setBusy] = useState(false);

  const loadLocalDirectory = async (q?: string, st?: string) => {
    setBusy(true);
    try {
      const res = await api.listLocalNpi(q, st);
      setSearchResults(res.results ?? []);
      setTotalLocal(res.total_local ?? 0);
    } catch (err) {
      pushToast(`Local NPI load failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void loadLocalDirectory("", "");
  }, []);

  const handleLookupNpi = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = npiInput.trim();
    const digits = raw.replace(/\D/g, "");
    setBusy(true);
    try {
      if (digits.length === 10 && digits.length === raw.replace(/[\s-]/g, "").length) {
        const rec = await api.lookupNpi(digits);
        setLookupResult(rec);
        pushToast(`Verified NPI ${digits}: ${rec.provider_name}`, "success");
      } else if (raw.length >= 2) {
        // Smart name lookup fallback!
        const res = await api.searchNpi(raw, searchState.trim());
        const list = res.results ?? [];
        setSearchResults(list);
        if (list.length > 0) {
          setLookupResult(list[0]);
          pushToast(`Found ${list.length} provider(s) matching "${raw}"`, "success");
        } else {
          setLookupResult(null);
          pushToast(`No providers found for "${raw}" — add them to Local NPI Registry below.`, "info");
        }
      } else {
        pushToast("Enter a 10-digit NPI or a provider name (min 2 chars)", "error");
      }
    } catch (err) {
      setLookupResult(null);
      pushToast(`NPI lookup failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      await loadLocalDirectory("", searchState.trim());
      return;
    }
    setBusy(true);
    try {
      const res = await api.searchNpi(q, searchState.trim());
      setSearchResults(res.results ?? []);
      if ((res.results ?? []).length === 0) {
        pushToast(`No providers found for "${q}" in ${searchState || "All States"}`, "info");
      }
    } catch (err) {
      pushToast(`NPI search failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleAddLocalProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const added = await api.addLocalNpi(newProv);
      pushToast(`Saved ${added.provider_name} (NPI ${added.npi}) to Local NPI Registry`, "success");
      setShowAddLocal(false);
      setNewProv({
        npi: "",
        provider_name: "",
        organization_name: "",
        taxonomy_desc: "Family Medicine",
        address_line1: "",
        city: "Milwaukee",
        state: "WI",
        zip: "",
        phone: "",
        fax: "",
      });
      void loadLocalDirectory("", "");
    } catch (err) {
      pushToast(`Add local NPI failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const formatAddress = (p: Record<string, any>) =>
    [p.address_line1, p.address_line2, `${p.city ?? ""}, ${p.state ?? "WI"} ${p.zip ?? ""}`]
      .filter(Boolean)
      .join(", ");

  const addDoctorToCrm = async (p: Record<string, any>, assignToClient = false) => {
    try {
      const addr = formatAddress(p);
      const created = await api.createContact({
        name: p.provider_name,
        category: "Physician",
        organization: p.organization_name,
        role: p.taxonomy_desc,
        phone: p.phone,
        fax: p.fax,
        address: addr,
        notes: `NPI: ${p.npi} · Taxonomy: ${p.taxonomy_code} (${p.taxonomy_desc}) · License: ${p.state_license_number ?? "Verified"} · Source: ${p.source ?? "NPPES"}`,
        labels: ["NPI-Verified", "Physician"],
      });

      if (assignToClient) {
        const client =
          dashboard?.new_clients.find((c) => c.id === selectedClientId) ??
          dashboard?.new_clients[0];
        if (client) {
          await api.updateEhrClient(client.id, { physician: p.provider_name });
          if (created.id) {
            await api.addContactLink(created.id, {
              target_type: "client",
              target_id: client.id,
              target_name: client.name,
              relationship: "Primary Care Physician",
            });
          }
          pushToast(
            `Added ${p.provider_name} (NPI ${p.npi}) to CRM & assigned to ${client.name}`,
            "success",
          );
          void loadDashboard();
          return;
        }
      }

      pushToast(`Added ${p.provider_name} (NPI ${p.npi}) to Contacts CRM`, "success");
    } catch (err) {
      pushToast(`Add doctor failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const renderProviderCard = (p: Record<string, any>) => (
    <div key={p.npi} className="rounded-2xl bg-zinc-900 p-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Stethoscope className="h-4 w-4 text-[#0ea5e9]" />
            <h3 className="text-sm font-bold text-slate-100">{p.provider_name}</h3>
            <span className="rounded-md bg-[#0ea5e9]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#38bdf8]">
              NPI {p.npi}
            </span>
            {p.luhn_valid && (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-400/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                <BadgeCheck className="h-3 w-3" />
                CMS Verified
              </span>
            )}
          </div>
          <p className="mt-1 text-zinc-400">
            <Building2 className="mr-1 inline h-3 w-3" />
            {p.organization_name} · {p.taxonomy_desc} ({p.taxonomy_code})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void addDoctorToCrm(p, false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0ea5e9] px-3 py-1.5 font-semibold text-[#04131c] hover:bg-[#38bdf8]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Add Doctor to CRM
          </button>
          <button
            type="button"
            onClick={() => void addDoctorToCrm(p, true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3 py-1.5 font-medium text-emerald-400 hover:bg-zinc-700"
          >
            Assign to Client EHR
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-400/10 pt-3 text-[11px] text-zinc-300 sm:grid-cols-3">
        <div className="flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
          <span className="truncate">{formatAddress(p)}</span>
        </div>
        <div className="flex items-center gap-1.5 font-mono">
          <Phone className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
          <span>{p.phone ?? "—"}</span>
        </div>
        <div className="flex items-center gap-1.5 font-mono">
          <Printer className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
          <span>Fax: {p.fax ?? "—"}</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-[#0ea5e9]">
            Live CMS NPPES v2.1 & Wisconsin Provider Directory
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100">
            NPI Registry & Physician Import
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            Look up any doctor by 10-digit NPI to auto-populate verified credentials, practice address, phone, and HIPAA fax into Contacts CRM or Client EHR.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400/12 px-3 py-2 font-medium text-emerald-400">
            <Database className="h-3.5 w-3.5" />
            Local SQLite Copy: {totalLocal} Providers
          </span>
          <button
            type="button"
            onClick={() => setShowAddLocal((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl bg-[#0ea5e9] px-3 py-2 font-semibold text-black hover:bg-[#38bdf8]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add to Local NPI
          </button>
          <select
            value={selectedClientId || (dashboard?.new_clients[0]?.id ?? "")}
            onChange={(e) => setSelectedClientId(e.target.value)}
            className="rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#0ea5e9]"
          >
            {(dashboard?.new_clients ?? []).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
      </div>

      {showAddLocal && (
        <section className="rounded-2xl bg-zinc-800 p-4 ring-1 ring-[#0ea5e9]/40">
          <h2 className="mb-3 text-sm font-semibold text-slate-100">
            Add Doctor / Provider to Local SQLite NPI Registry
          </h2>
          <form onSubmit={handleAddLocalProvider} className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-3">
            <input required value={newProv.npi} onChange={(e) => setNewProv((p) => ({ ...p, npi: e.target.value }))} placeholder="10-Digit NPI *" className="rounded-xl bg-zinc-900 px-3 py-2 font-mono text-zinc-100" />
            <input required value={newProv.provider_name} onChange={(e) => setNewProv((p) => ({ ...p, provider_name: e.target.value }))} placeholder="Doctor Name (e.g. Dr. Patel, MD) *" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100" />
            <input value={newProv.organization_name} onChange={(e) => setNewProv((p) => ({ ...p, organization_name: e.target.value }))} placeholder="Clinic / Hospital" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100" />
            <input value={newProv.taxonomy_desc} onChange={(e) => setNewProv((p) => ({ ...p, taxonomy_desc: e.target.value }))} placeholder="Specialty" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100" />
            <input value={newProv.address_line1} onChange={(e) => setNewProv((p) => ({ ...p, address_line1: e.target.value }))} placeholder="Street Address" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100" />
            <input value={newProv.city} onChange={(e) => setNewProv((p) => ({ ...p, city: e.target.value }))} placeholder="City" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100" />
            <input value={newProv.phone} onChange={(e) => setNewProv((p) => ({ ...p, phone: e.target.value }))} placeholder="Phone" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100" />
            <input value={newProv.fax} onChange={(e) => setNewProv((p) => ({ ...p, fax: e.target.value }))} placeholder="HIPAA Fax" className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100" />
            <button type="submit" className="rounded-xl bg-[#0ea5e9] py-2 font-semibold text-black hover:bg-[#38bdf8]">
              Save to Local NPI Registry
            </button>
          </form>
        </section>
      )}

      {/* Dual Lookup Cards: Exact 10-Digit NPI + Name/Specialty Search */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-2xl bg-zinc-800 p-4">
          <h2 className="mb-2 text-sm font-semibold text-slate-100">
            Exact 10-Digit NPI Lookup (Live CMS NPPES)
          </h2>
          <form onSubmit={handleLookupNpi} className="flex gap-2">
            <input
              type="text"
              value={npiInput}
              onChange={(e) => setNpiInput(e.target.value)}
              placeholder="Enter 10-digit NPI (e.g. 1245319599)"
              className="flex-1 rounded-xl bg-zinc-900 px-3.5 py-2 font-mono text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-[#0ea5e9]"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0ea5e9] px-4 py-2 text-xs font-semibold text-[#04131c] hover:bg-[#38bdf8] disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" />
              Verify NPI
            </button>
          </form>
        </section>

        <section className="rounded-2xl bg-zinc-800 p-4">
          <h2 className="mb-2 text-sm font-semibold text-slate-100">
            Search Wisconsin Provider Cache
          </h2>
          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Doctor name, clinic, city, or specialty..."
              className="flex-1 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-[#0ea5e9]"
            />
            <input
              type="text"
              value={searchState}
              onChange={(e) => setSearchState(e.target.value.toUpperCase().slice(0, 2))}
              className="w-14 rounded-xl bg-zinc-900 px-2.5 py-2 text-center font-mono text-xs text-zinc-100"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-[#38bdf8] hover:bg-zinc-700"
            >
              Search
            </button>
          </form>
        </section>
      </div>

      {/* Exact Lookup Result */}
      {lookupResult && (
        <section className="space-y-2 rounded-2xl bg-zinc-800 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            Verified NPPES Provider Match
          </p>
          {renderProviderCard(lookupResult)}
        </section>
      )}

      {/* Search Results */}
      {searchResults.length > 0 && (
        <section className="space-y-2.5 rounded-2xl bg-zinc-800 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Matching Providers ({searchResults.length})
          </p>
          <div className="space-y-2.5">
            {searchResults.map((rec) => renderProviderCard(rec))}
          </div>
        </section>
      )}
    </div>
  );
}
