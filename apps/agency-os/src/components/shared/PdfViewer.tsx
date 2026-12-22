import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Maximize2,
  Minus,
  MoveHorizontal,
  Plus,
  Printer,
  RefreshCw,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * PdfViewer — the single shared PDF viewer for Personal Care Agency OS.
 *
 * Used by Forms studio, Agency Drive preview, fax preview/annotation and
 * e-sign (PdfSignatureViewer). Elegant clinical dark chrome around the
 * browser's native PDF renderer: page navigation, zoom, fit width / fit
 * page, download, print, open-in-tab, loading and error states.
 *
 * The document is fetched as a blob first so failures (auth, 404, network)
 * surface as an honest error state instead of a blank frame, and so
 * download/print act on the exact bytes being viewed. Page count is read
 * from the PDF structure when available; when it cannot be determined the
 * page controls still work without inventing a total.
 */

export interface PdfViewerProps {
  /** PDF source: same-origin API path, blob: or data: URL. */
  src: string;
  title: string;
  subtitle?: string;
  /** Download filename; defaults to a slug of the title. */
  fileName?: string;
  className?: string;
  /** Height of the document area (Tailwind class). */
  heightClassName?: string;
  /** Overlay rendered over the document area (e.g. fax annotation canvas). */
  children?: React.ReactNode;
}

type ZoomMode = "fit-width" | "fit-page" | number;

const ZOOM_STEPS = [50, 75, 100, 125, 150, 200];

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "document";
}

/** Best-effort page count from raw PDF bytes; null when undeterminable. */
function countPdfPages(bytes: ArrayBuffer): number | null {
  try {
    const text = new TextDecoder("latin1").decode(
      bytes.slice(0, Math.min(bytes.byteLength, 8 * 1024 * 1024)),
    );
    let best = 0;
    for (const match of text.matchAll(/\/Count\s+(\d+)/g)) {
      best = Math.max(best, Number(match[1]));
    }
    if (best > 0 && best < 10000) return best;
    const pages = text.match(/\/Type\s*\/Page[^s]/g)?.length ?? 0;
    return pages > 0 ? pages : null;
  } catch {
    return null;
  }
}

export default function PdfViewer({
  src,
  title,
  subtitle,
  fileName,
  className = "",
  heightClassName = "h-[560px]",
  children,
}: PdfViewerProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [zoom, setZoom] = useState<ZoomMode>("fit-width");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setLoading(true);
    setError(null);
    setBlobUrl(null);
    setPageCount(null);
    setPage(1);
    setPageInput("1");

    (async () => {
      try {
        const res = await fetch(src, { credentials: "same-origin" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        if (cancelled) return;
        const type = blob.type || "application/pdf";
        if (!type.includes("pdf") && !src.startsWith("blob:")) {
          // Some endpoints omit/mislabel the type; trust the bytes instead.
          const head = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
          const magic = String.fromCharCode(...head);
          if (!magic.startsWith("%PDF")) {
            throw new Error("The server did not return a PDF document.");
          }
        }
        const pdfBlob =
          blob.type === "application/pdf"
            ? blob
            : new Blob([blob], { type: "application/pdf" });
        setPageCount(countPdfPages(await pdfBlob.arrayBuffer()));
        objectUrl = URL.createObjectURL(pdfBlob);
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        setBlobUrl(objectUrl);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Could not load this PDF.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, reloadKey]);

  const frameSrc = useMemo(() => {
    if (!blobUrl) return undefined;
    const zoomParam =
      zoom === "fit-width"
        ? "page-width"
        : zoom === "fit-page"
          ? "page-fit"
          : String(zoom);
    return `${blobUrl}#page=${page}&zoom=${zoomParam}&toolbar=0&navpanes=0&scrollbar=1`;
  }, [blobUrl, page, zoom]);

  const goToPage = useCallback(
    (next: number) => {
      const clamped = Math.max(
        1,
        pageCount ? Math.min(next, pageCount) : next,
      );
      setPage(clamped);
      setPageInput(String(clamped));
    },
    [pageCount],
  );

  const stepZoom = (direction: 1 | -1) => {
    const current = typeof zoom === "number" ? zoom : 100;
    const idx = ZOOM_STEPS.findIndex((z) => z >= current);
    const base = idx === -1 ? ZOOM_STEPS.length - 1 : idx;
    const next =
      ZOOM_STEPS[
        Math.max(0, Math.min(ZOOM_STEPS.length - 1, base + direction))
      ];
    setZoom(next);
  };

  const handlePrint = () => {
    try {
      frameRef.current?.contentWindow?.focus();
      frameRef.current?.contentWindow?.print();
    } catch {
      if (blobUrl) window.open(blobUrl, "_blank", "noopener,noreferrer");
    }
  };

  const downloadName = fileName ?? `${slugify(title)}.pdf`;
  const toolBtn =
    "inline-flex items-center justify-center rounded-full p-2 text-[#a9b6c0] transition hover:bg-white/[0.07] hover:text-white disabled:opacity-35 disabled:hover:bg-transparent";
  const fitBtn = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-medium transition ${
      active
        ? "bg-[#7bd0ff] font-semibold text-[#0b1117]"
        : "text-[#a9b6c0] hover:bg-white/[0.07] hover:text-white"
    }`;

  return (
    <div
      data-pdf-viewer="shared"
      className={`flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0e141b] shadow-[0_18px_50px_-24px_rgba(0,0,0,0.8)] ${className}`}
    >
      {/* Chrome */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-white/[0.07] bg-[#11181f] px-4 py-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#7bd0ff]/15">
          <FileText className="h-4 w-4 text-[#7bd0ff]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold leading-tight text-white" title={title}>
            {title}
          </p>
          {subtitle && (
            <p className="truncate text-[11px] leading-tight text-[#8b98a3]" title={subtitle}>
              {subtitle}
            </p>
          )}
        </div>

        {/* Page navigation */}
        <div className="flex items-center gap-0.5" aria-label="Page navigation">
          <button
            type="button"
            className={toolBtn}
            onClick={() => goToPage(page - 1)}
            disabled={!blobUrl || page <= 1}
            title="Previous page"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="flex items-center gap-1 text-[12px] text-[#a9b6c0]">
            <input
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value.replace(/[^0-9]/g, ""))}
              onBlur={() => goToPage(Number(pageInput) || 1)}
              onKeyDown={(e) => {
                if (e.key === "Enter") goToPage(Number(pageInput) || 1);
              }}
              inputMode="numeric"
              aria-label="Page number"
              className="w-10 rounded-lg border border-white/[0.1] bg-[#0b1117] px-1.5 py-1 text-center text-[12px] font-medium text-white outline-none focus:border-[#7bd0ff]/60"
            />
            {pageCount ? <span>/ {pageCount}</span> : null}
          </span>
          <button
            type="button"
            className={toolBtn}
            onClick={() => goToPage(page + 1)}
            disabled={!blobUrl || (pageCount !== null && page >= pageCount)}
            title="Next page"
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Zoom */}
        <div className="flex items-center gap-0.5" aria-label="Zoom">
          <button
            type="button"
            className={toolBtn}
            onClick={() => stepZoom(-1)}
            disabled={!blobUrl}
            title="Zoom out"
            aria-label="Zoom out"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="min-w-[52px] text-center text-[12px] font-medium text-[#c3ccd4]">
            {zoom === "fit-width"
              ? "Fit width"
              : zoom === "fit-page"
                ? "Fit page"
                : `${zoom}%`}
          </span>
          <button
            type="button"
            className={toolBtn}
            onClick={() => stepZoom(1)}
            disabled={!blobUrl}
            title="Zoom in"
            aria-label="Zoom in"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="hidden items-center gap-1 sm:flex" aria-label="Fit">
          <button
            type="button"
            className={fitBtn(zoom === "fit-width")}
            onClick={() => setZoom("fit-width")}
            title="Fit page width"
          >
            <MoveHorizontal className="h-3.5 w-3.5" /> Width
          </button>
          <button
            type="button"
            className={fitBtn(zoom === "fit-page")}
            onClick={() => setZoom("fit-page")}
            title="Fit whole page"
          >
            <Maximize2 className="h-3.5 w-3.5" /> Page
          </button>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            className={toolBtn}
            onClick={handlePrint}
            disabled={!blobUrl}
            title="Print"
            aria-label="Print PDF"
          >
            <Printer className="h-4 w-4" />
          </button>
          {blobUrl ? (
            <a
              href={blobUrl}
              download={downloadName}
              className={toolBtn}
              title="Download PDF"
              aria-label="Download PDF"
            >
              <Download className="h-4 w-4" />
            </a>
          ) : (
            <button type="button" className={toolBtn} disabled aria-label="Download PDF">
              <Download className="h-4 w-4" />
            </button>
          )}
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className={toolBtn}
            title="Open in new tab"
            aria-label="Open PDF in new tab"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </div>

      {/* Document area */}
      <div className={`relative w-full bg-[#232a31] ${heightClassName}`}>
        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-[#a9b6c0]">
            <Loader2 className="h-7 w-7 animate-spin text-[#7bd0ff]" />
            <p className="text-[12.5px]">Loading document…</p>
          </div>
        )}
        {!loading && error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#ffb4ab]/12">
              <AlertTriangle className="h-5 w-5 text-[#ffb4ab]" />
            </span>
            <div>
              <p className="text-[13.5px] font-semibold text-white">
                This PDF could not be loaded
              </p>
              <p className="mt-1 text-[12px] text-[#8b98a3]">{error}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#7bd0ff] px-4 py-2 text-[12px] font-semibold text-[#0b1117] transition hover:bg-[#a7e0ff]"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Try again
              </button>
              <a
                href={src}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-4 py-2 text-[12px] font-medium text-[#c3ccd4] transition hover:bg-white/[0.12] hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open original
              </a>
            </div>
          </div>
        )}
        {!loading && !error && frameSrc && (
          <iframe
            ref={frameRef}
            src={frameSrc}
            title={title}
            className="absolute inset-0 h-full w-full border-0"
          />
        )}
        {children}
      </div>
    </div>
  );
}
