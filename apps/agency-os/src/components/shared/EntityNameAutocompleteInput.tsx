import { Building2, HeartPulse, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

export interface NameSuggestion {
  entity_type: "client" | "staff" | "contact";
  id: string;
  name: string;
  subtitle: string;
  email: string;
  phone: string;
  fax: string;
  address: string;
}

interface EntityNameAutocompleteInputProps {
  value: string;
  onChange: (value: string) => void;
  onSelectEntity?: (entity: NameSuggestion) => void;
  entityTypes?: string;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

export default function EntityNameAutocompleteInput({
  value,
  onChange,
  onSelectEntity,
  entityTypes,
  placeholder = "Start typing a client, PCW, or contact name...",
  className = "w-full rounded-lg border border-slate-400/20 bg-[#0b1117] px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-500",
  ariaLabel = "Name",
}: EntityNameAutocompleteInputProps) {
  const [suggestions, setSuggestions] = useState<NameSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    const q = value.trim();
    if (!open && q.length < 1) return;
    const timer = window.setTimeout(() => {
      api
        .suggestNames(q, entityTypes, 8)
        .then((res) => setSuggestions(res.suggestions ?? []))
        .catch(() => setSuggestions([]));
    }, 120);
    return () => window.clearTimeout(timer);
  }, [value, entityTypes, open]);

  return (
    <div ref={containerRef} className="relative w-full">
      <input
        type="text"
        value={value}
        aria-label={ariaLabel}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
        className={className}
      />

      {open && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-lg border border-slate-400/20 bg-[#101820] p-1 shadow-xl">
          {suggestions.map((item) => (
            <button
              key={`${item.entity_type}-${item.id}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(item.name);
                onSelectEntity?.(item);
                setOpen(false);
              }}
              className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-slate-200 transition hover:bg-sky-500/15 hover:text-sky-200"
            >
              <span className="flex min-w-0 items-center gap-2">
                {item.entity_type === "client" ? (
                  <HeartPulse className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                ) : item.entity_type === "staff" ? (
                  <Users className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                )}
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{item.name}</span>
                  <span className="block truncate text-[10px] text-slate-400">
                    {item.subtitle}
                    {item.phone ? ` · ${item.phone}` : ""}
                  </span>
                </span>
              </span>
              <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[9px] uppercase text-slate-400">
                {item.entity_type}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
