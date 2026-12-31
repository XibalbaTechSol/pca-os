import {
  ArrowRight,
  Download,
  FileSignature,
  HeartPulse,
  Moon,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { NAV_MODULES } from "@/lib/navModules";
import { useAgencyStore, type AgencyView } from "@/store/agencyStore";

interface PaletteItem {
  id: string;
  group: "Actions" | "Modules" | "Clients" | "Referrals" | "Pending e-Sign";
  label: string;
  meta: string;
  icon: ReactNode;
  run: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export default function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const {
    theme,
    setTheme,
    setActiveView,
    dashboard,
    openClientEhr,
    openPdfSigner,
    pushToast,
    loadDashboard,
  } = useAgencyStore();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setActiveIndex(0);
      return;
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(timer);
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const isDark = theme === "clinical-dark";
    const list: PaletteItem[] = [
      {
        id: "act-theme",
        group: "Actions",
        label: isDark ? "Switch to Clinical Light theme" : "Switch to Clinical Dark theme",
        meta: "Appearance",
        icon: isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />,
        run: () => setTheme(isDark ? "clinical-light" : "clinical-dark"),
      },
      {
        id: "act-rachel",
        group: "Actions",
        label: "Open Nurse Rachel AI Copilot",
        meta: "Assistant",
        icon: <Sparkles className="h-4 w-4" style={{ color: "var(--pca-accent)" }} />,
        run: () => setActiveView("chat"),
      },
      {
        id: "act-sweep",
        group: "Actions",
        label: "Run DHS 105.17 Deficiency Sweep",
        meta: "Governance",
        icon: <ShieldCheck className="h-4 w-4" style={{ color: "var(--pca-teal)" }} />,
        run: () => {
          void api
            .deficiencySweep()
            .then((res) => {
              pushToast(`Deficiency sweep complete (${res.overall_score ?? res.score ?? 100}%)`, "success");
              void loadDashboard();
            })
            .catch((err) => pushToast(`Sweep failed: ${String(err)}`, "error"));
          setActiveView("audit");
        },
      },
      {
        id: "act-verify-audit",
        group: "Actions",
        label: "Verify Audit Hash Chain",
        meta: "Security",
        icon: <ShieldCheck className="h-4 w-4" style={{ color: "var(--pca-accent)" }} />,
        run: () => {
          void api
            .verifyAuditLogChain()
            .then((r) => pushToast(`Audit chain: ${r.status ?? (r.valid ? "VERIFIED" : "CHECKED")}`, "success"))
            .catch((err) => pushToast(`Audit verify failed: ${String(err)}`, "error"));
        },
      },
      {
        id: "act-payroll-csv",
        group: "Actions",
        label: "Export Payroll CSV",
        meta: "Operations",
        icon: <Download className="h-4 w-4" style={{ color: "var(--pca-accent)" }} />,
        run: () => window.open(api.payrollExportCsvUrl(), "_blank", "noopener,noreferrer"),
      },
    ];

    for (const m of NAV_MODULES) {
      const Icon = m.icon;
      list.push({
        id: `mod-${m.id}`,
        group: "Modules",
        label: m.full ?? m.label,
        meta: m.section,
        icon: <Icon className="h-4 w-4" />,
        run: () => setActiveView(m.id as AgencyView),
      });
    }

    for (const c of (dashboard?.new_clients ?? []).slice(0, 30)) {
      list.push({
        id: `cli-${c.id}`,
        group: "Clients",
        label: String(c.name ?? c.full_name ?? "Client"),
        meta: `Client EHR${c.payer ? ` · ${c.payer}` : ""}`,
        icon: <HeartPulse className="h-4 w-4" style={{ color: "var(--pca-teal)" }} />,
        run: () => openClientEhr(String(c.id)),
      });
    }

    for (const r of (dashboard?.referrals ?? []).slice(0, 20)) {
      list.push({
        id: `ref-${r.id}`,
        group: "Referrals",
        label: String(r.name ?? "Referral"),
        meta: `Intake · ${String(r.stage ?? "open")}`,
        icon: <Users className="h-4 w-4" style={{ color: "var(--pca-accent)" }} />,
        run: () => setActiveView("referral-intake"),
      });
    }

    for (const doc of (dashboard?.esign_queue ?? []).filter((d) => d.status !== "SIGNED").slice(0, 15)) {
      list.push({
        id: `doc-${doc.id}`,
        group: "Pending e-Sign",
        label: `${doc.form_number} · ${doc.client_name}`,
        meta: doc.title,
        icon: <FileSignature className="h-4 w-4" style={{ color: "var(--pca-warning)" }} />,
        run: () => openPdfSigner(doc),
      });
    }

    return list;
  }, [theme, setTheme, setActiveView, dashboard, openClientEhr, openPdfSigner, pushToast, loadDashboard]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 22);
    return items
      .filter(
        (i) =>
          i.label.toLowerCase().includes(q) ||
          i.meta.toLowerCase().includes(q) ||
          i.group.toLowerCase().includes(q),
      )
      .slice(0, 28);
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter" && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].run();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  const grouped = filtered.reduce<Record<string, PaletteItem[]>>((acc, item) => {
    (acc[item.group] ??= []).push(item);
    return acc;
  }, {});

  let flatIdx = -1;

  return (
    <div
      className="pca-animate-backdrop fixed inset-0 z-[110] flex items-start justify-center px-4 pt-[10vh] backdrop-blur-[10px]"
      style={{ backgroundColor: "var(--pca-backdrop)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global search and commands"
        className="pca-animate-modal flex max-h-[72vh] w-full max-w-xl flex-col overflow-hidden rounded-[22px] border"
        style={{
          backgroundColor: "var(--pca-surface)",
          borderColor: "var(--pca-border-strong)",
          boxShadow: "var(--pca-shadow-lg)",
        }}
      >
        <div
          className="flex items-center gap-3 border-b px-4 py-3.5"
          style={{ borderColor: "var(--pca-border)" }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: "var(--pca-accent)" }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search modules, clients, referrals, e-Sign, or actions…"
            className="w-full bg-transparent text-sm outline-none"
            style={{ color: "var(--pca-ink)" }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full hover:bg-[var(--pca-hover)]"
            style={{ color: "var(--pca-subtle)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-xs" style={{ color: "var(--pca-subtle)" }}>
              No matching modules, records, or commands for &ldquo;{query}&rdquo;.
            </p>
          ) : (
            Object.entries(grouped).map(([group, groupItems]) => (
              <div key={group} className="mb-2 last:mb-0">
                <p
                  className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.06em]"
                  style={{ color: "var(--pca-subtle)" }}
                >
                  {group}
                </p>
                {groupItems.map((item) => {
                  flatIdx += 1;
                  const idx = flatIdx;
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        item.run();
                        onClose();
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-[13px] transition-colors"
                      style={
                        active
                          ? { backgroundColor: "var(--pca-accent-soft)", color: "var(--pca-ink)" }
                          : { color: "var(--pca-ink)" }
                      }
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="shrink-0" style={{ color: active ? "var(--pca-accent)" : "var(--pca-muted)" }}>
                          {item.icon}
                        </span>
                        <span className="truncate font-medium">{item.label}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 text-[11px]" style={{ color: "var(--pca-subtle)" }}>
                        <span className="hidden sm:inline">{item.meta}</span>
                        {active && <ArrowRight className="h-3 w-3" style={{ color: "var(--pca-accent)" }} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div
          className="flex items-center justify-between border-t px-4 py-2 text-[11px]"
          style={{ borderColor: "var(--pca-border)", color: "var(--pca-subtle)" }}
        >
          <span>Use ↑ ↓ to navigate · Enter to open</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}
