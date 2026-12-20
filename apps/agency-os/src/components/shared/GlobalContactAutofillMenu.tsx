import { Building2, HeartPulse, Sparkles, Users, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

interface AutofillEntity {
  entity_type: "client" | "staff" | "contact";
  id: string;
  name: string;
  subtitle: string;
  email: string;
  phone: string;
  fax: string;
  address: string;
}

function setNativeInputValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  val: string,
) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (setter) {
    setter.call(el, val);
  } else {
    el.value = val;
  }
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function inferFieldValue(
  el: HTMLInputElement | HTMLTextAreaElement | null,
  ent: AutofillEntity,
): string {
  if (!el) return ent.name;
  const hint = `${el.name || ""} ${el.id || ""} ${el.placeholder || ""} ${el.getAttribute("aria-label") || ""} ${el.type || ""}`.toLowerCase();
  if (hint.includes("email")) return ent.email || ent.name;
  if (hint.includes("fax")) return ent.fax || ent.phone || ent.name;
  if (hint.includes("phone") || hint.includes("tel") || hint.includes("dial")) {
    return ent.phone || ent.name;
  }
  if (hint.includes("addr") || hint.includes("street")) {
    return ent.address || ent.name;
  }
  if (el instanceof HTMLTextAreaElement) {
    return [
      `Name: ${ent.name} (${ent.subtitle})`,
      ent.phone ? `Phone: ${ent.phone}` : "",
      ent.fax ? `Fax: ${ent.fax}` : "",
      ent.email ? `Email: ${ent.email}` : "",
      ent.address ? `Address: ${ent.address}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }
  return ent.name;
}

export default function GlobalContactAutofillMenu() {
  const { pushToast } = useAgencyStore();
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    targetEl: HTMLInputElement | HTMLTextAreaElement | null;
    isPdfContext: boolean;
  } | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<AutofillEntity[]>([]);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const inputEl = target.closest("input, textarea") as
        | HTMLInputElement
        | HTMLTextAreaElement
        | null;
      const formEl = target.closest("form");
      const pdfEl = target.closest("iframe, embed, object, [data-pdf-viewer='true']");

      // Only intercept right-click inside inputs, forms, or PDF viewers
      if (!inputEl && !formEl && !pdfEl) return;
      if (inputEl && (inputEl.type === "checkbox" || inputEl.type === "radio" || inputEl.type === "file")) {
        return;
      }

      e.preventDefault();
      const x = Math.min(e.clientX, window.innerWidth - 340);
      const y = Math.min(e.clientY, window.innerHeight - 360);
      setQuery("");
      setMenu({
        x: Math.max(12, x),
        y: Math.max(12, y),
        targetEl: inputEl,
        isPdfContext: Boolean(pdfEl),
      });
    };

    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };

    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("mousedown", onClickOutside);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("mousedown", onClickOutside);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!menu) return;
    const t = window.setTimeout(() => {
      api
        .suggestNames(query.trim(), undefined, 8)
        .then((res) => setResults(res.suggestions ?? []))
        .catch(() => setResults([]));
    }, 100);
    return () => window.clearTimeout(t);
  }, [menu, query]);

  if (!menu) return null;

  function applyEntity(ent: AutofillEntity, explicitValue?: string) {
    const val = explicitValue ?? inferFieldValue(menu?.targetEl ?? null, ent);
    if (menu?.targetEl) {
      setNativeInputValue(menu.targetEl, val);
      menu.targetEl.focus();
      pushToast(`Auto-filled "${val.slice(0, 42)}" from ${ent.name}`, "success");
    } else {
      const summary = [
        `${ent.name} (${ent.subtitle})`,
        ent.phone ? `Phone: ${ent.phone}` : "",
        ent.fax ? `Fax: ${ent.fax}` : "",
        ent.email ? `Email: ${ent.email}` : "",
        ent.address ? `Address: ${ent.address}` : "",
      ]
        .filter(Boolean)
        .join(" | ");
      void navigator.clipboard?.writeText(summary);
      window.dispatchEvent(new CustomEvent("pca:autofill-contact", { detail: ent }));
      pushToast(`Auto-fill data ready for ${ent.name} (copied & broadcast to PDF/Form)`, "success");
    }
    setMenu(null);
  }

  return (
    <div
      ref={menuRef}
      style={{ left: menu.x, top: menu.y }}
      className="fixed z-[100] w-80 overflow-hidden rounded-xl border border-sky-500/35 bg-[#101820] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-400/15 bg-[#15202b] px-3 py-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-300">
          <Sparkles className="h-3.5 w-3.5" />
          {menu.isPdfContext ? "Auto-Fill PDF from Contact" : "Auto-Fill Field from Contact"}
        </div>
        <button
          type="button"
          onClick={() => setMenu(null)}
          className="text-slate-400 hover:text-slate-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="p-2">
        <input
          autoFocus
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Client, PCW, or Contact..."
          className="w-full rounded-lg border border-slate-400/20 bg-[#0b1117] px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-500"
        />
      </div>

      <div className="max-h-64 space-y-1 overflow-y-auto px-2 pb-2">
        {results.map((ent) => (
          <div
            key={`${ent.entity_type}-${ent.id}`}
            className="rounded-lg border border-slate-400/10 bg-[#0b1117] p-2 hover:border-sky-500/35"
          >
            <button
              type="button"
              onClick={() => applyEntity(ent)}
              className="flex w-full items-center justify-between gap-2 text-left text-xs"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                {ent.entity_type === "client" ? (
                  <HeartPulse className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                ) : ent.entity_type === "staff" ? (
                  <Users className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                )}
                <span className="truncate font-semibold text-slate-100">{ent.name}</span>
              </span>
              <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[9px] uppercase text-slate-400">
                {ent.entity_type}
              </span>
            </button>
            <div className="mt-1.5 flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => applyEntity(ent, ent.name)}
                className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-sky-300 hover:bg-slate-700"
              >
                Name
              </button>
              {ent.phone && (
                <button
                  type="button"
                  onClick={() => applyEntity(ent, ent.phone)}
                  className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-emerald-300 hover:bg-slate-700"
                >
                  Phone
                </button>
              )}
              {ent.fax && (
                <button
                  type="button"
                  onClick={() => applyEntity(ent, ent.fax)}
                  className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-amber-300 hover:bg-slate-700"
                >
                  Fax
                </button>
              )}
              {ent.email && (
                <button
                  type="button"
                  onClick={() => applyEntity(ent, ent.email)}
                  className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-sky-200 hover:bg-slate-700"
                >
                  Email
                </button>
              )}
              {ent.address && (
                <button
                  type="button"
                  onClick={() => applyEntity(ent, ent.address)}
                  className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
                >
                  Address
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
