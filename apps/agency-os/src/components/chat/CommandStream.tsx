import { ArrowUp, Bot, ChevronDown, ChevronUp, Lock, Mic, MicOff, Sparkles, User } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import { useVoiceDictation } from "@/hooks/useVoiceDictation";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { parseOpenUISegments } from "@/lib/openui-parser";
import { useAgencyStore } from "@/store/agencyStore";

interface CommandStreamProps {
  actionHandlers: OpenUIActionHandlers;
  /** "widget" = compact floating panel; "full" = dedicated chat view. */
  variant?: "widget" | "full";
  /** Human label for the module the user is currently in (context awareness). */
  contextLabel?: string;
  /** Context-aware quick prompts; falls back to the statutory set. */
  suggestions?: string[];
}

const QUICK_CHIPS = [
  "Walk me through a Prior Auth for a client",
  "Open F-82009 HIPAA ROI PDF for live e-signature",
  "Draft a HIPAA Email to an MCO Care Manager",
  "Open SRFax HIPAA Fax queue & cover sheet",
  "Show VoIP calls, SMS & Telehealth script",
  "Show live EVV shifts & Milwaukee geofence map",
  "Scrub 837P Medicaid claims & payer mix",
  "Run DHS 105.17 DQA compliance readiness check",
];

/* ------------------------------------------------------------------ */
/* Minimal, safe inline markdown renderer (no HTML injection)          */
/* ------------------------------------------------------------------ */

type InlineToken = { kind: "text" | "bold" | "italic" | "code"; value: string };

const INLINE_PATTERN = /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_)/g;
const HEADING_PATTERN = /^\s*#{1,4}\s+(.*)$/;
const ORDERED_ITEM = /^\s*\d+[.)]\s+(.*)$/;
const UNORDERED_ITEM = /^\s*[-*+]\s+(.*)$/;

function tokenizeInline(line: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let cursor = 0;
  for (const match of line.matchAll(INLINE_PATTERN)) {
    const index = match.index ?? 0;
    if (index > cursor) tokens.push({ kind: "text", value: line.slice(cursor, index) });
    const raw = match[0];
    if (raw.startsWith("`")) {
      tokens.push({ kind: "code", value: raw.slice(1, -1) });
    } else if (raw.startsWith("**") || raw.startsWith("__")) {
      tokens.push({ kind: "bold", value: raw.slice(2, -2) });
    } else {
      tokens.push({ kind: "italic", value: raw.slice(1, -1) });
    }
    cursor = index + raw.length;
  }
  if (cursor < line.length) tokens.push({ kind: "text", value: line.slice(cursor) });
  return tokens;
}

function InlineMarkdown({ text }: { text: string }) {
  return (
    <>
      {tokenizeInline(text).map((token, index) => {
        if (token.kind === "code") {
          return (
            <code
              key={index}
              className="border border-[#3e4850] bg-[#0b0e12] px-1 py-0.5 font-mono text-[12px] text-[#7bd0ff]"
            >
              {token.value}
            </code>
          );
        }
        if (token.kind === "bold") {
          return (
            <strong key={index} className="font-semibold text-[#e1e2e8]">
              {token.value}
            </strong>
          );
        }
        if (token.kind === "italic") {
          return (
            <em key={index} className="text-[#bec8d2]">
              {token.value}
            </em>
          );
        }
        return <React.Fragment key={index}>{token.value}</React.Fragment>;
      })}
    </>
  );
}

function MarkdownBlock({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let key = 0;
  let paragraph: string[] = [];
  let listItems: string[] = [];
  let listOrdered = false;

  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    const para = paragraph;
    paragraph = [];
    blocks.push(
      <p key={key++} className="leading-relaxed">
        {para.map((line, index) => (
          <React.Fragment key={index}>
            {index > 0 && <br />}
            <InlineMarkdown text={line} />
          </React.Fragment>
        ))}
      </p>,
    );
  };

  const flushList = () => {
    if (listItems.length === 0) return;
    const items = listItems;
    const ordered = listOrdered;
    listItems = [];
    const Tag = ordered ? "ol" : "ul";
    blocks.push(
      <Tag
        key={key++}
        className={`ml-4 space-y-1 text-[13px] text-[#e1e2e8] ${
          ordered ? "list-decimal" : "list-disc"
        } marker:text-[#7bd0ff]`}
      >
        {items.map((item, index) => (
          <li key={index} className="leading-relaxed">
            <InlineMarkdown text={item} />
          </li>
        ))}
      </Tag>,
    );
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+$/, "");
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }
    const heading = line.match(HEADING_PATTERN);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push(
        <p
          key={key++}
          className="mb-1 [font-family:var(--font-serif)] text-xs font-semibold uppercase tracking-wider text-[#bec8d2]"
        >
          <InlineMarkdown text={heading[1]} />
        </p>,
      );
      continue;
    }
    const ordered = line.match(ORDERED_ITEM);
    const unordered = line.match(UNORDERED_ITEM);
    if (ordered || unordered) {
      flushParagraph();
      const isOrdered = Boolean(ordered);
      if (listItems.length > 0 && listOrdered !== isOrdered) flushList();
      listOrdered = isOrdered;
      listItems.push((ordered ?? unordered)![1]);
      continue;
    }
    flushList();
    paragraph.push(line.trim());
  }
  flushParagraph();
  flushList();

  return <div className="space-y-2 text-[13px] leading-relaxed text-[#e1e2e8]">{blocks}</div>;
}

const INTERNAL_LINE = /(did:integrity:|BCC_[A-Z_.]+|integrity_bcc|:::openui|OPENUI\s*$)/;
function splitInternal(text: string): { clean: string; internal: string[] } {
  const internal: string[] = [];
  const clean = text.split(/\r?\n/).filter((line) => {
    if (INTERNAL_LINE.test(line)) { internal.push(line.trim()); return false; }
    return true;
  }).join("\n").trim();
  return { clean, internal };
}

function shortStamp(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function CommandStream({
  actionHandlers,
  variant = "full",
  contextLabel,
  suggestions,
}: CommandStreamProps) {
  const compact = variant === "widget";
  const chips = suggestions?.length ? suggestions : QUICK_CHIPS;
  const {
    messages,
    composerText,
    setComposerText,
    chatBusy,
    sendChat,
    useHarness,
    setUseHarness,
    saveArtifact,
  } = useAgencyStore();
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [showChips, setShowChips] = useState(true);
  const voice = useVoiceDictation((spoken) =>
    setComposerText(composerText ? `${composerText} ${spoken}` : spoken),
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatBusy]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendChat();
  };

  return (
    <div className={`flex h-full min-h-0 flex-1 flex-col text-[#e1e2e8] ${compact ? "bg-transparent" : "bg-[#0b0e12]"}`}>
      {/* Thread header (full view only; widget header lives in App) */}
      {!compact && (
      <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-[#3e4850] bg-[#191c20] px-5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-mono text-xs text-[#7bd0ff] tabular-nums">NURSE RACHEL AI</span>
          <span className="text-[#88929b]">|</span>
          <span className="truncate text-xs text-[#bec8d2]">
            WI Medicaid · DHS 105.17 / EVV / 837P
          </span>
        </div>
        <span className="hidden shrink-0 font-mono text-[11px] text-[#4fdbc8] tabular-nums sm:inline">
          CONTEXT: WI MEDICAID / PCA
        </span>
      </div>
      )}

      {/* Messages */}
      <div className={`min-h-0 flex-1 overflow-y-auto ${compact ? "space-y-3 px-3.5 pb-3 pt-4" : "space-y-5 px-4 py-4 sm:px-6 lg:px-8"}`}>
        {messages.map((msg) => {
          if (msg.role === "user") {
            return (
              <div key={msg.id} className={`flex items-start gap-2.5 ${compact ? "ml-auto max-w-[92%] flex-row-reverse" : "max-w-4xl gap-3"}`}>
                {!compact && (<div className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#3e4850] bg-[#272a2f]">
                  <User className="h-3.5 w-3.5 text-[#e1e2e8]" />
                </div>)}
                <div className={compact ? "min-w-0 rounded-2xl rounded-br-md bg-teal-600/90 px-3.5 py-2.5" : "min-w-0 flex-1 border border-[#4a5560] bg-[#1a1f25] p-4"}>
                  {!compact && (<div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="[font-family:var(--font-serif)] text-xs font-semibold text-[#e1e2e8]">
                      Agency Clinician
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-[#88929b] tabular-nums">
                      {shortStamp(msg.timestamp)}
                    </span>
                  </div>)}
                  <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-[#e1e2e8]">
                    {msg.content}
                  </p>
                </div>
              </div>
            );
          }

          const segments = parseOpenUISegments(msg.content, false);
          return (
            <div key={msg.id} className={`flex items-start ${compact ? "max-w-[96%] gap-2" : "max-w-4xl gap-3"}`}>
              <div className={compact ? "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-500/15 ring-1 ring-teal-400/40" : "flex h-7 w-7 shrink-0 items-center justify-center border border-[#7bd0ff] bg-[#7bd0ff]/15"}>
                <Bot className="h-3.5 w-3.5 text-[#7bd0ff]" />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="[font-family:var(--font-serif)] text-xs font-semibold text-[#7bd0ff]">
                    Nurse Rachel AI
                  </span>
                  {msg.inferenceLabel && (
                    <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-[#4fdbc8] ring-1 ring-white/10">{msg.inferenceLabel}</span>
                  )}
                  {msg.memoryLabel && (
                    <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-[#bec8d2] ring-1 ring-white/10">{msg.memoryLabel}</span>
                  )}
                  <span className="ml-auto font-mono text-[10px] text-[#88929b] tabular-nums">
                    {shortStamp(msg.timestamp)}
                  </span>
                </div>

                {segments.map((seg) => {
                  if (seg.type === "openui") {
                    const internalHeavy = INTERNAL_LINE.test(seg.content);
                    const card = (
                      <OpenUIRenderer
                        code={seg.content}
                        isStreaming={!seg.isComplete}
                        actionHandlers={actionHandlers}
                        onSaveArtifact={(code) =>
                          void saveArtifact("Pinned AI Component", code, msg.content.slice(0, 120))
                        }
                      />
                    );
                    return internalHeavy ? (
                      <details key={`${msg.id}-${seg.offset}`} className="text-[11px] text-[#88929b]">
                        <summary className="cursor-pointer select-none">Technical details</summary>
                        <div className="mt-2">{card}</div>
                      </details>
                    ) : (
                      <div key={`${msg.id}-${seg.offset}`} className={compact ? undefined : "border border-[#4a5560] bg-[#14181d] p-3 text-[#e8edf2] shadow-sm"}>
                        {card}
                      </div>
                    );
                  }
                  const { clean, internal } = splitInternal(seg.content);
                  if (!clean && internal.length === 0) return null;
                  return (
                    <div key={`${msg.id}-${seg.offset}`} className={compact ? "rounded-2xl rounded-bl-md bg-white/[0.06] px-3.5 py-2.5 ring-1 ring-white/10" : "border border-[#4a5560] bg-[#171b20] p-4"}>
                      {clean && <MarkdownBlock text={clean} />}
                      {internal.length > 0 && (
                        <details className="mt-1 text-[11px] text-[#88929b]">
                          <summary className="cursor-pointer select-none">Technical details</summary>
                          <pre className="mt-1 whitespace-pre-wrap break-all font-mono text-[10px]">{internal.join("\n")}</pre>
                        </details>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {chatBusy && (
          <div className="flex items-center gap-2 border border-[#3e4850] bg-[#191c20] px-3 py-2 font-mono text-[11px] text-[#bec8d2]">
            <span className="h-1.5 w-1.5 animate-pulse bg-[#7bd0ff]" />
            Rachel is thinking…
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick prompt chips */}
      <div className={compact ? "shrink-0 px-3.5 pb-1 pt-2" : "shrink-0 border-t border-[#3e4850] bg-[#191c20] px-4 py-2 sm:px-6"}>
        {!compact && (
        <button
          type="button"
          onClick={() => setShowChips((v) => !v)}
          aria-expanded={showChips}
          className="mb-1.5 flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b] transition-colors hover:text-[#e1e2e8]"
        >
          Quick statutory prompts
          {showChips ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
        </button>
        )}
        {(compact || showChips) && (
        <div className="flex gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {chips.map((chip) => (
            <button
              key={chip}
              type="button"
              title={chip}
              onClick={() => void sendChat(chip)}
              className={compact ? "max-w-[85%] shrink-0 truncate whitespace-nowrap rounded-full bg-white/[0.06] px-3 py-1.5 text-[11px] text-slate-200 ring-1 ring-white/10 transition hover:bg-teal-500/20 hover:ring-teal-400/40" : "max-w-[85%] shrink-0 truncate whitespace-nowrap rounded-full border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 text-[11px] text-[#bec8d2] transition-colors hover:border-[#7bd0ff] hover:text-[#e1e2e8] sm:max-w-none"}
            >
              {chip}
            </button>
          ))}
        </div>
        )}
      </div>

      {/* Composer */}
      <form onSubmit={handleSubmit} className={compact ? "shrink-0 px-3.5 pb-3 pt-1.5" : "shrink-0 border-t border-[#3e4850] bg-[#191c20] p-4"}>
        <div className="flex items-center gap-2">
          <div className={compact ? "flex flex-1 items-center rounded-full bg-white/[0.07] px-3.5 py-2 ring-1 ring-white/10 focus-within:ring-teal-400/60" : "flex flex-1 items-center border border-[#3e4850] bg-[#0b0e12] px-3 py-2 focus-within:border-[#7bd0ff]"}>
            <Sparkles className="mr-2 h-3.5 w-3.5 shrink-0 text-[#7bd0ff]" />
            <input
              type="text"
              value={composerText}
              onChange={(e) => setComposerText(e.target.value)}
              aria-label={compact && contextLabel ? `Ask Rachel about ${contextLabel}` : "Ask Rachel"}
              placeholder={compact ? "Ask Rachel…" : "Ask Nurse Rachel AI about DHS 105.17, ForwardHealth PA, or EVV rounding..."}
              className="w-full min-w-0 border-none bg-transparent p-0 text-[13px] text-[#e1e2e8] placeholder:text-[#88929b] outline-none"
            />
          </div>
          <button
            type="button"
            onClick={voice.toggle}
            disabled={!voice.supported}
            aria-label={voice.listening ? "Stop voice dictation" : "Dictate command"}
            aria-pressed={voice.listening}
            title={!voice.supported ? "Voice dictation is not supported in this browser" : voice.listening ? "Stop voice dictation" : "Dictate command"}
            className={`flex h-9 w-9 shrink-0 items-center justify-center border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              voice.listening
                ? "border-[#ffb4ab] bg-[#ffb4ab]/15 text-[#ffb4ab]"
                : "border-[#3e4850] bg-[#1d2024] text-[#bec8d2] hover:border-[#7bd0ff] hover:text-[#7bd0ff]"
            }`}
          >
            {voice.listening ? <MicOff className="h-4 w-4 animate-pulse" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="submit"
            disabled={chatBusy || !composerText.trim()}
            className={compact ? "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-500 text-white transition hover:bg-teal-400 disabled:opacity-40" : "flex h-9 shrink-0 items-center gap-1.5 bg-[#7bd0ff] px-4 text-xs font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff] disabled:opacity-40"}
          >
            <ArrowUp className="h-4 w-4" />
            {!compact && "Send"}
          </button>
        </div>
        {voice.error && (
          <p role="status" className="mt-1.5 text-[11px] text-[#ffb4ab]">{voice.error}</p>
        )}
        <div className={compact ? "mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-400" : "mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#bec8d2]"}>
          <div className="flex items-center gap-1.5 text-[#4fdbc8]">
            <Lock className="h-3.5 w-3.5" />
            <span>PHI De-Identified</span>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-[#88929b]">
            <input
              type="checkbox"
              checked={useHarness}
              onChange={(e) => setUseHarness(e.target.checked)}
              className="accent-[#7bd0ff]"
            />
            <span>{compact ? "Harness" : "Use Rachel harness"}</span>
          </label>
          {!compact && <span className="min-w-0 truncate text-[#88929b]" title="Harness on = configured LLM provider answers with conversation history; synthesizer only if provider unavailable.">{useHarness ? "Inference: live LLM harness (history on)" : "Inference: synthesizer only (harness off)"}</span>}
        </div>
      </form>
    </div>
  );
}
