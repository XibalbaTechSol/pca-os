import { MapPin } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

export interface AddressSuggestion {
  label: string;
  street?: string;
  city?: string;
  state?: string;
  zip?: string;
  lat?: number | null;
  lng?: number | null;
  source?: string;
}

interface AddressAutocompleteInputProps {
  value: string;
  onChange: (value: string) => void;
  onSelectSuggestion?: (suggestion: AddressSuggestion) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

export default function AddressAutocompleteInput({
  value,
  onChange,
  onSelectSuggestion,
  placeholder = "Start typing street, city, or ZIP...",
  className = "w-full rounded-lg border border-slate-400/20 bg-[#0b1117] px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-500",
  ariaLabel = "Street Address",
}: AddressAutocompleteInputProps) {
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const q = value.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(() => {
      setLoading(true);
      api
        .suggestAddresses(q, 6)
        .then((res) => {
          setSuggestions(res.suggestions ?? []);
        })
        .catch(() => {
          setSuggestions([]);
        })
        .finally(() => setLoading(false));
    }, 180);
    return () => window.clearTimeout(timer);
  }, [value]);

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative">
        <input
          type="text"
          value={value}
          aria-label={ariaLabel}
          autoComplete="street-address"
          onFocus={() => {
            if (value.trim().length >= 2) setOpen(true);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className={className}
        />
        {loading && (
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-sky-400">
            ...
          </span>
        )}
      </div>

      {open && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-52 overflow-y-auto rounded-lg border border-slate-400/20 bg-[#101820] p-1 shadow-xl">
          {suggestions.map((item, idx) => (
            <button
              key={`${item.label}-${idx}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(item.label);
                onSelectSuggestion?.(item);
                setOpen(false);
              }}
              className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-slate-200 transition hover:bg-sky-500/15 hover:text-sky-200"
            >
              <span className="flex items-center gap-1.5 truncate">
                <MapPin className="h-3 w-3 shrink-0 text-sky-400" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.source && (
                <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[9px] uppercase text-slate-400">
                  {item.source === "agency_db"
                    ? "Agency"
                    : item.source === "wi_directory"
                      ? "WI"
                      : "US"}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
