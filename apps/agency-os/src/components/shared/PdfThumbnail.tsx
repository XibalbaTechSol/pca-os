import { Expand, FileText, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import PdfViewer from "@/components/shared/PdfViewer";

/**
 * PdfThumbnail — small first-page PDF preview for cards/rows.
 * Lazily fetches the document (same-origin, like PdfViewer) when scrolled
 * into view and renders page 1 fitted inside the card. Clicking blows it
 * up into the full shared PdfViewer modal, unless onOpen is supplied
 * (e.g. fax annotation / e-sign flows keep their own opener).
 * Graceful fallback: document icon when the PDF cannot be rendered.
 */

export interface PdfThumbnailProps {
  src: string;
  title: string;
  subtitle?: string;
  fileName?: string;
  /** Sizing for the thumbnail box (Tailwind classes). */
  className?: string;
  /** Custom opener; defaults to the shared PdfViewer modal. */
  onOpen?: () => void;
}

const blobCache = new Map<string, Promise<string>>();

function loadPdfBlobUrl(src: string): Promise<string> {
  let cached = blobCache.get(src);
  if (!cached) {
    cached = (async () => {
      const res = await fetch(src, { credentials: "same-origin" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const head = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
      if (!String.fromCharCode(...head).startsWith("%PDF")) {
        throw new Error("Not a PDF");
      }
      const pdfBlob =
        blob.type === "application/pdf"
          ? blob
          : new Blob([blob], { type: "application/pdf" });
      return URL.createObjectURL(pdfBlob);
    })();
    cached.catch(() => blobCache.delete(src));
    blobCache.set(src, cached);
  }
  return cached;
}

export default function PdfThumbnail({
  src,
  title,
  subtitle,
  fileName,
  className = "aspect-[8.5/11] w-full",
  onOpen,
}: PdfThumbnailProps) {
  const boxRef = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || visible) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setVisible(true);
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible || !src) return;
    let cancelled = false;
    setFailed(false);
    loadPdfBlobUrl(src)
      .then((url) => {
        if (!cancelled) setBlobUrl(url);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, src]);

  const open = () => (onOpen ? onOpen() : setExpanded(true));

  return (
    <>
      <button
        ref={boxRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          open();
        }}
        title={`Preview ${title}`}
        aria-label={`Preview ${title}`}
        data-pdf-thumbnail="true"
        className={`group relative block overflow-hidden rounded-xl border border-white/[0.09] bg-[#232a31] text-left transition hover:border-[#7bd0ff]/60 focus:outline-none focus:ring-2 focus:ring-[#7bd0ff]/50 ${className}`}
      >
        {blobUrl && !failed ? (
          <iframe
            src={`${blobUrl}#page=1&zoom=page-fit&toolbar=0&navpanes=0&scrollbar=0`}
            title={`${title} — first page preview`}
            tabIndex={-1}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full border-0 bg-white"
          />
        ) : (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-gradient-to-b from-white/[0.05] to-transparent px-2 text-center">
            {visible && !failed ? (
              <Loader2 className="h-5 w-5 animate-spin text-[#7bd0ff]" />
            ) : (
              <FileText className="h-6 w-6 text-[#7bd0ff]" />
            )}
            <span className="line-clamp-2 text-[10px] font-medium leading-tight text-[#a9b6c0]">
              {failed ? "Preview unavailable — click to open" : title}
            </span>
          </span>
        )}
        <span className="absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded-full bg-black/65 px-2 py-1 text-[10px] font-semibold text-white opacity-0 backdrop-blur-sm transition group-hover:opacity-100">
          <Expand className="h-3 w-3" /> Expand
        </span>
      </button>

      {expanded && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${title}`}
          onClick={() => setExpanded(false)}
        >
          <div
            className="flex max-h-full w-full max-w-5xl flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="min-w-0 truncate text-[13px] font-semibold text-white" title={title}>
                {title}
              </p>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Close preview"
                className="shrink-0 rounded-full bg-white/[0.08] p-2 text-[#c3ccd4] transition hover:bg-white/[0.14] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <PdfViewer
              src={src}
              title={title}
              subtitle={subtitle}
              fileName={fileName}
              heightClassName="h-[72dvh]"
            />
          </div>
        </div>
      )}
    </>
  );
}
