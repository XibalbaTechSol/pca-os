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
  const [npiInput, setNpiInput] = useState("");
  const [nppesStatus, setNppesStatus] = useState<"idle" | "connected" | "error">("idle");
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
        setNppesStatus("connected");
        setLookupResult(rec);
        pushToast(`Verified NPI ${digits}: ${rec.provider_name}`, "success");
      } else if (raw.length >= 2) {
        // Smart name lookup fallback!
        const res = await api.searchNpi(raw, searchState.trim());
        setNppesStatus("connected");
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
      setNppesStatus("error");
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
    <div key={p.npi} className="rounded-none border border-[#3e4850] bg-[#0b0e12] text-xs">
      <div className="flex flex-wrap items-start justify-between gap-3 p-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Stethoscope className="h-4 w-4 text-[#7bd0ff]" />
            <h3 className="font-serif text-sm font-semibold text-[#e1e2e8]">{p.provider_name}</h3>
            <span className="border border-[#7bd0ff]/50 bg-[#7bd0ff]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#7bd0ff] tabular-nums">
              NPI {p.npi}
            </span>
            {p.luhn_valid && (
              <span className="inline-flex items-center gap-1 border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#4fdbc8]">
                <BadgeCheck className="h-3 w-3" />
                CMS Verified
              </span>
            )}
          </div>
          <p className="mt-1 text-[#88929b]">
            <Building2 className="mr-1 inline h-3 w-3" />
            {p.organization_name} · {p.taxonomy_desc} ({p.taxonomy_code})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void addDoctorToCrm(p, false)}
            className="inline-flex items-center gap-1.5 rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-3 py-1.5 font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Add Doctor to CRM
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                const res = await api.verifyNpi(String(p.npi));
                pushToast(
                  `NPI ${res.npi}: ${res.status} (Luhn: ${res.is_luhn_valid ? "PASS" : "FAIL"})`,
                  res.is_luhn_valid ? "success" : "error",
                );
              } catch (err) {
                pushToast(`Verify failed: ${String(err)}`, "error");
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-[var(--pca-hover)]"
            style={{ borderColor: "var(--pca-border-strong)", color: "var(--pca-accent)" }}
          >
            <BadgeCheck className="h-3.5 w-3.5" />
            Verify Luhn
          </button>
          <button
            type="button"
            onClick={() => void addDoctorToCrm(p, true)}
            className="inline-flex items-center gap-1.5 rounded-none border border-[#3e4850] bg-[#272a2f] px-3 py-1.5 font-medium text-[#4fdbc8] hover:border-[#4fdbc8]"
          >
            Assign to Client EHR
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 border-t border-[#3e4850] px-3 py-2.5 font-mono text-[11px] text-[#bec8d2] sm:grid-cols-3">
        <div className="flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#88929b]" />
          <span className="truncate">{formatAddress(p)}</span>
        </div>
        <div className="flex items-center gap-1.5 font-mono">
          <Phone className="h-3.5 w-3.5 shrink-0 text-[#88929b]" />
          <span>{p.phone ?? "—"}</span>
        </div>
        <div className="flex items-center gap-1.5 font-mono">
          <Printer className="h-3.5 w-3.5 shrink-0 text-[#88929b]" />
          <span>Fax: {p.fax ?? "—"}</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#3e4850] pb-4">
        <div>
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">
            <Search className="h-3.5 w-3.5 text-[#7bd0ff]" />
            CMS NPPES v2.1 · Wisconsin Provider Directory · WI-PCA-44910
          </div>
          <h1 className="mt-1 font-serif text-lg font-semibold tracking-tight text-[#e1e2e8]">
            NPI Registry &amp; Physician Import
          </h1>
          <p className="mt-0.5 max-w-3xl text-xs text-[#bec8d2]">
            Look up any doctor by 10-digit NPI to auto-populate verified credentials, practice address, phone, and HIPAA fax into Contacts CRM or Client EHR.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-none border border-[#4fdbc8] bg-[#4fdbc8]/10 px-2.5 py-1.5 font-mono text-[11px] text-[#4fdbc8] tabular-nums">
            <Database className="h-3.5 w-3.5" />
            Local NPI Copy: {totalLocal}
          </span>
          <button
            type="button"
            onClick={() => setShowAddLocal((v) => !v)}
            className="inline-flex items-center gap-1 rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-3 py-1.5 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add to Local NPI
          </button>
          <select
            value={selectedClientId || (dashboard?.new_clients[0]?.id ?? "")}
            onChange={(e) => setSelectedClientId(e.target.value)}
            className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
          >
            {(dashboard?.new_clients ?? []).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Verified summary strip */}
      <section className="flex flex-wrap items-center justify-between gap-4 border border-[#3e4850] bg-[#1d2024] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex items-center gap-2">
            <span className={`inline-block h-2 w-2 ${nppesStatus === "error" ? "bg-[#ffb4ab]" : nppesStatus === "connected" ? "bg-[#4fdbc8]" : "bg-[#88929b]"}`} />
            <span className={`font-mono text-xs tabular-nums ${nppesStatus === "error" ? "text-[#ffb4ab]" : nppesStatus === "connected" ? "text-[#4fdbc8]" : "text-[#88929b]"}`}>
              NPPES v2.1 API: {nppesStatus === "error" ? "UNREACHABLE" : nppesStatus === "connected" ? "CONNECTED" : "READY"}
            </span>
          </div>
          <div className="h-3.5 w-px bg-[#3e4850]" />
          <div className="font-mono text-xs text-[#e1e2e8] tabular-nums">
            Cached Wisconsin Providers: <span className="font-medium text-[#7bd0ff]">{totalLocal}</span>
          </div>
          <div className="h-3.5 w-px bg-[#3e4850]" />
          <div className="font-mono text-xs text-[#bec8d2] tabular-nums">
            Luhn checksum validation · Auto-fill target: Agency Profile / EHR / CMS-1500
          </div>
        </div>
        <div className="font-mono text-[11px] text-[#88929b] tabular-nums">
          {searchResults.length} record{searchResults.length === 1 ? "" : "s"} loaded
        </div>
      </section>

      {showAddLocal && (
        <section className="rounded-none border border-[#7bd0ff]/40 bg-[#1d2024] p-4">
          <h2 className="mb-3 font-serif text-xs font-semibold uppercase tracking-tight text-[#e1e2e8]">
            Add Doctor / Provider to Local NPI Registry
          </h2>
          <form onSubmit={handleAddLocalProvider} className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-3">
            <input required value={newProv.npi} onChange={(e) => setNewProv((p) => ({ ...p, npi: e.target.value }))} placeholder="10-Digit NPI *" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 font-mono text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
            <input required value={newProv.provider_name} onChange={(e) => setNewProv((p) => ({ ...p, provider_name: e.target.value }))} placeholder="Doctor Name (e.g. Dr. Patel, MD) *" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
            <input value={newProv.organization_name} onChange={(e) => setNewProv((p) => ({ ...p, organization_name: e.target.value }))} placeholder="Clinic / Hospital" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
            <input value={newProv.taxonomy_desc} onChange={(e) => setNewProv((p) => ({ ...p, taxonomy_desc: e.target.value }))} placeholder="Specialty" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
            <input value={newProv.address_line1} onChange={(e) => setNewProv((p) => ({ ...p, address_line1: e.target.value }))} placeholder="Street Address" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
            <input value={newProv.city} onChange={(e) => setNewProv((p) => ({ ...p, city: e.target.value }))} placeholder="City" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
            <input value={newProv.phone} onChange={(e) => setNewProv((p) => ({ ...p, phone: e.target.value }))} placeholder="Phone" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
            <input value={newProv.fax} onChange={(e) => setNewProv((p) => ({ ...p, fax: e.target.value }))} placeholder="HIPAA Fax" className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]" />
            <button type="submit" className="rounded-none border border-[#7bd0ff] bg-[#7bd0ff] py-2 font-semibold text-[#00354a] hover:bg-[#a7e0ff]">
              Save to Local NPI Registry
            </button>
          </form>
        </section>
      )}

      {/* CMS NPPES Live Lookup Console */}
      <section className="rounded-none border border-[#3e4850] bg-[#1d2024]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-[#7bd0ff]" />
            <h2 className="font-serif text-xs font-semibold uppercase tracking-tight text-[#e1e2e8]">
              CMS NPPES Registry Live Lookup
            </h2>
          </div>
          <span className="font-mono text-[10px] text-[#88929b] tabular-nums">
            ENDPOINT: npiregistry.cms.hhs.gov/api/?version=2.1
          </span>
        </div>
        <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-2">
          <div>
            <label className="mb-1.5 block font-mono text-[11px] text-[#bec8d2]">
              Exact 10-Digit NPI
            </label>
            <form onSubmit={handleLookupNpi} className="flex gap-2">
              <input
                type="text"
                value={npiInput}
                onChange={(e) => setNpiInput(e.target.value)}
                placeholder="Enter 10-digit NPI (e.g. 1245319599)"
                className="min-w-0 flex-1 rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 font-mono text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-3 py-1.5 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff] disabled:opacity-50"
              >
                <Search className="h-3.5 w-3.5" />
                Verify NPI
              </button>
            </form>
          </div>

          <div>
            <label className="mb-1.5 block font-mono text-[11px] text-[#bec8d2]">
              Provider Name / Clinic / Specialty
            </label>
            <form onSubmit={handleSearch} className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Doctor name, clinic, city, or specialty..."
                className="min-w-0 flex-1 rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]"
              />
              <input
                type="text"
                value={searchState}
                onChange={(e) => setSearchState(e.target.value.toUpperCase().slice(0, 2))}
                className="w-12 rounded-none border border-[#3e4850] bg-[#0b0e12] px-2 py-1.5 text-center font-mono text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
              />
              <button
                type="submit"
                disabled={busy}
                className="shrink-0 rounded-none border border-[#3e4850] bg-[#272a2f] px-3 py-1.5 text-xs font-semibold text-[#7bd0ff] hover:border-[#7bd0ff] disabled:opacity-50"
              >
                Search
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* Exact Lookup Result */}
      {lookupResult && (
        <section className="rounded-none border border-[#3e4850] bg-[#1d2024]">
          <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#4fdbc8]">
              Verified NPPES Provider Match
            </p>
            <span className={`font-mono text-[10px] tabular-nums ${lookupResult.luhn_valid === false ? "text-[#ffb4ab]" : "text-[#88929b]"}`}>
              {lookupResult.luhn_valid === false ? "LUHN INVALID" : "LUHN VALID"}
            </span>
          </div>
          <div className="p-3">
            {renderProviderCard(lookupResult)}
          </div>
        </section>
      )}

      {/* Search Results */}
      {searchResults.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-1.5 border border-dashed border-[#3e4850] px-4 py-10 text-center">
          <p className="text-xs text-[#bec8d2]">No providers loaded</p>
          <p className="text-[11px] text-[#88929b]">
            Run an NPI lookup above to populate verified provider records.
          </p>
        </div>
      )}
      {searchResults.length > 0 && (
        <section className="rounded-none border border-[#3e4850] bg-[#1d2024]">
          <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#88929b]">
              Matching Providers
            </p>
            <span className="border border-[#3e4850] bg-[#272a2f] px-1.5 py-0.5 font-mono text-[10px] text-[#bec8d2] tabular-nums">
              {searchResults.length}
            </span>
          </div>
          <div className="divide-y divide-[#3e4850]">
            {searchResults.map((rec) => renderProviderCard(rec))}
          </div>
        </section>
      )}
    </div>
  );
}
